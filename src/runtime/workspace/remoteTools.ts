import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { basename, isAbsolute, relative as localRelative, resolve as localResolve, sep } from "node:path";
import { awaitWithAbort } from "../abort.js";
import { validateTerminalInput } from "../terminal/PersistentTerminalRuntime.js";
import { sanitizeSessionIdForPath } from "../../session/storage/ProjectSessionStorage.js";
import { join, posix } from "node:path";
import type { ToolRegistry } from "../../tool/registry/ToolRegistry.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../tool/protocol/types.js";
import { PilotDeckToolRuntimeError } from "../../tool/protocol/errors.js";
import { classifyBashPermission } from "../../tool/builtin/bash/permissions.js";
import { createReadFileTool } from "../../tool/builtin/readFile.js";
import { findActualStrings, replaceMatches } from "../../tool/builtin/filesystem/editNormalization.js";
import { editNotebookContent } from "../../tool/builtin/editNotebook.js";
import { extractGlobBaseDirectory, formatGlobResult } from "../../tool/builtin/glob.js";
import { globPatternToRegExp } from "../../tool/builtin/filesystem/globPattern.js";
import { formatTaskOutputText, formatTaskWaitText, type TaskOutputResult, type TaskWaitResult } from "../../tool/builtin/taskTools.js";
import { RemoteTerminalStream } from "./RemoteTerminalStream.js";
import { RemoteOperationError, SshWorkspace } from "./SshWorkspace.js";

const WORKSPACE_TOOLS = new Set(["read_file", "write_file", "edit_file", "edit_notebook", "glob", "grep", "bash", "terminal", "task_create", "task_list", "task_wait", "task_output", "task_stop"]);
const missing = (e: unknown) => /No such file or directory|os error 2\b/.test(String(e));
const output = (text: string, data?: unknown) => ({ content: [{ type: "text" as const, text }], ...(data === undefined ? {} : { data }) });

function checkRemoteCancellation(signal?: AbortSignal): void {
  if (signal?.aborted) throw new PilotDeckToolRuntimeError("tool_aborted", "Remote tool call cancelled.");
}

// Only literal inspections skip shell observation. Never infer safety from
// a command prefix: redirects, substitutions and compound commands still track.
function inspection(command: string): boolean {
  return /^(?:pwd|whoami|uptime|screen -ls|nvidia-smi|(?:ls|df|free|wc|head|tail|cat)(?:[ \t]+[a-zA-Z0-9_./-]+)*)$/.test(command.trim());
}

/** Keep model schemas and central permissions; replace only the execution host. */
export function bindRemoteTools(registry: ToolRegistry, workspace: SshWorkspace, projectKey: string) {
  const snapshots = new Map<string, string>();
  const cursors = new Map<string, { stdout: RemoteTerminalStream; stderr: RemoteTerminalStream }>();
  const owners = new Set<string>();
  const releases = new Map<string, () => Promise<void>>();
  const processOwners = new Map<string, string>();
  const remember = (owner: string, id: string, release?: () => Promise<void>) => {
    owners.add(owner);
    processOwners.set(id, owner);
    if (release) releases.set(id, release);
  };
  type PendingStart = { owner: string; release?: () => Promise<void>; signal?: AbortSignal; checking?: boolean };
  const unresolved = new Map<string, PendingStart>();
  const reconcile = async (operationId: string, start: PendingStart) => {
    if (start.checking) return;
    start.checking = true;
    try {
      const { owner, release, signal } = start;
      const stop = signal?.aborted;
      const { processId } = await workspace.call<{ processId: string | null }>("process.reconcileSpawn", {
        operationId, owner, ...(stop ? { stop: true } : {}),
      });
      unresolved.delete(operationId);
      if (!processId) { await release?.(); return; }
      remember(owner, processId, release);
      if (!stop) keepStopHandler(owner, processId, signal);
    } finally { start.checking = false; }
  };
  const failedStart = async (error: unknown, owner: string, release?: () => Promise<void>, signal?: AbortSignal) => {
    if (error instanceof RemoteOperationError && error.uncertainMethod === "process.spawn" && error.operationId) {
      const start = { owner, release, signal };
      unresolved.set(error.operationId, start);
      if (signal?.aborted) void reconcile(error.operationId, start).catch(() => { /* poll retries after reconnect */ });
    } else await release?.();
  };
  // A lost close acknowledgement must not strand a running command. Retry
  // only IDs explicitly stopped by this turn, never an owner's other tasks.
  const stopping = new Map<string, string>();
  const closing = new Set<string>();
  const requestStop = (owner: string, id: string) => {
    if (closing.has(id)) return;
    stopping.set(id, owner);
    closing.add(id);
    void workspace.close(owner, id).then(
      () => stopping.delete(id),
      error => { if (String(error).includes("PROCESS_GONE:")) stopping.delete(id); },
    ).finally(() => closing.delete(id));
  };
  // A disconnect can end observation before the user presses Stop. Keep
  // cancellation attached to this turn until the Worker confirms exit.
  const stopHandlers = new Map<string, () => void>();
  const keepStopHandler = (owner: string, id: string, signal?: AbortSignal) => {
    if (!signal || !processOwners.has(id)) return;
    if (signal.aborted) { requestStop(owner, id); return; }
    const cancel = () => requestStop(owner, id);
    stopHandlers.get(id)?.();
    signal.addEventListener("abort", cancel, { once: true });
    stopHandlers.set(id, () => signal.removeEventListener("abort", cancel));
  };
  const releaseConnection = workspace.connection.retain();
  let disposed = false, starting = 0;
  const settle = async (id: string) => {
    stopHandlers.get(id)?.();
    stopHandlers.delete(id);
    stopping.delete(id);
    processOwners.delete(id);
    const release = releases.get(id);
    if (release) { releases.delete(id); await release(); }
  };
  const ownerFor = (context: PilotDeckToolRuntimeContext) => `${projectKey}:${context.sessionId}`;
  function isLocalRead(value: unknown, context: PilotDeckToolRuntimeContext): boolean {
    if (typeof value !== "string" || !isAbsolute(value)) return false;
    const localPath = localResolve(value);
    if (context.allowedReadFiles?.some(path => localResolve(path) === localPath)) return true;
    const managed = join(projectKey, ".pilotdeck", "tool-results", sanitizeSessionIdForPath(context.sessionId));
    const relative = localRelative(managed, localPath);
    return relative !== ".." && !relative.startsWith(`..${sep}`) && !isAbsolute(relative);
  }
  function localReadContext(context: PilotDeckToolRuntimeContext, cwd = projectKey): PilotDeckToolRuntimeContext {
    return {
      ...context, cwd, fileHistory: undefined,
      permissionContext: { ...context.permissionContext, cwd, additionalWorkingDirectories: [] },
    };
  }
  function pathOf(value: unknown, write = false) {
    if (typeof value !== "string" || !value || value.includes("\0")) throw new Error("A valid workspace path is required.");
    if (isAbsolute(value) && !posix.isAbsolute(value)) throw new Error("Path is outside this remote workspace (local client path).");
    const absolute = posix.resolve(workspace.location.rootPath, value);
    const relative = posix.relative(workspace.location.rootPath, absolute);
    if (relative === ".." || relative.startsWith("../")) throw new Error("Path is outside this remote workspace.");
    if (write && relative.split("/").some(part => [".git", "node_modules", "dist"].includes(part))) throw new Error("Writing to a protected directory is not allowed.");
    return relative || ".";
  }
  async function mutate(input: any, context: PilotDeckToolRuntimeContext, notebook = false) {
    const relative = pathOf(input.file_path ?? input.notebook_path, true);
    const filePath = join(projectKey, relative), key = `${context.sessionId}:${relative}`;
    const work = async () => {
      const previous = await workspace.read(relative, context.abortSignal).catch(error => { if (missing(error)) return undefined; throw error; });
      const policy = context.writeSnapshotPolicy ?? "off";
      const stale = previous && policy !== "off" && snapshots.get(key) !== previous.version;
      if (stale && policy === "strict") throw new Error("Read the current file with read_file before editing; the file may have changed.");
      if (previous?.bytes.includes(0)) throw new Error("Text tools cannot overwrite a binary file.");
      let next: string;
      if (notebook) {
        if (!previous) throw new Error("Notebook does not exist.");
        next = editNotebookContent(previous.bytes.toString("utf8"), input).updated_file;
      } else if (input.content !== undefined) next = input.content;
      else {
        if (!previous || !input.old_string) throw new Error("edit_file requires an existing file and nonempty old_string.");
        const original = previous.bytes.toString("utf8");
        const matches = findActualStrings(original, input.old_string);
        if (!matches.length || (!input.replace_all && matches.length > 1)) throw new Error("old_string must match exactly once unless replace_all is set.");
        next = replaceMatches(original, matches, input.new_string);
      }
      await context.fileHistory?.trackEdit(filePath, context.messageId ?? context.turnId, { signal: context.abortSignal });
      checkRemoteCancellation(context.abortSignal);
      if (!previous) await workspace.mkdir(posix.dirname(relative), context.abortSignal);
      checkRemoteCancellation(context.abortSignal);
      const result = await workspace.write(relative, Buffer.from(next), previous?.version ?? null, context.abortSignal);
      snapshots.set(key, result.version);
      await context.fileHistory?.recordEdit?.(filePath, context.messageId ?? context.turnId, next);
      return output(`Updated remote file ${relative}${stale ? "\n\nWarning: write snapshot is missing or stale. Proceeding with current remote content." : ""}`, { filePath: posix.join(workspace.location.rootPath, relative), type: previous ? "update" : "create", content: next, originalFile: previous?.bytes.toString("utf8") ?? null });
    };
    return context.fileHistory?.runEdit ? context.fileHistory.runEdit(filePath, work, context.abortSignal) : work();
  }
  async function processRead(owner: string, id: string, wait: number, offset?: number, signal?: AbortSignal) {
    const previous = cursors.get(id);
    const stdout = previous && (offset === undefined || offset === previous.stdout.displayedOffset)
      ? previous.stdout : new RemoteTerminalStream(offset);
    const stderr = previous?.stderr ?? new RemoteTerminalStream();
    let r;
    try { r = await workspace.observe(owner, id, stdout.readOffset, stderr.readOffset, wait, signal); }
    catch (error) {
      if (String(error).includes("PROCESS_GONE:")) await settle(id);
      checkRemoteCancellation(signal);
      throw error;
    }
    const exited = r.status === "exited";
    if (exited) await settle(id);
    // Keep the last delivered cursor when an observation is cancelled in flight.
    checkRemoteCancellation(signal);
    const text = stdout.read(r.stdout, exited) + stderr.read(r.stderr, exited);
    cursors.set(id, { stdout, stderr });
    return { ...r, text, nextOffset: stdout.displayedOffset };
  }
  for (const original of registry.list()) {
    if (!WORKSPACE_TOOLS.has(original.name)) {
      if ((original.executionLocation === "workspace" || original.kind === "filesystem" || original.kind === "shell" || original.name === "execute_code") && original.name !== "read_skill" && original.executionLocation !== "local") {
        registry.unregister(original.name);
        registry.markUnavailable({ toolName: original.name, code: "unavailable", reason: "This tool has no remote workspace implementation; local fallback is disabled." }, original.aliases);
      }
      continue;
    }
    const tool: PilotDeckToolDefinition<any> = {
      ...original,
      executionLocation: "workspace",
      description: (original.name === "terminal"
        ? "Persistent Linux terminal on this project's SSH server. Open with command and no terminal_id; send literal input (including newline) with terminal_id and is_input=true; read incremental output with the ID and command=''; close with close=true and command=''. wait_ms limits observation, not lifetime. Keep the returned ID across calls and turns. Open an interactive shell to preserve cwd and environment. Disconnecting the desktop detaches; processes survive for 30 minutes without a client lease. Server/Worker restart invalidates IDs; never replay input to recreate state. Eight live terminals per session; 256 KiB retained output, 32 KiB per read, byte cursors. Use lifecycle='finite' for bounded writes to hold a checkpoint lease until exit; services do not attribute background changes to a turn. Each start/input/close requires permission. A prompt does not prove command success: inspect exit markers."
        : original.name === "grep" ? "Search remote workspace text with Rust regular expressions. Supports file/directory paths, glob/type filters and content/files_with_matches/count modes. For context or multiline queries use bash with an available remote search program."
        : original.description) + `\nExecution location: SSH ${workspace.connection.profile.name}, Linux workspace ${workspace.location.rootPath}. Paths refer to this remote workspace. Do not SSH again to reach it.`,
      checkAvailability: undefined,
      validateInput: undefined,
      checkPermissions: original.name === "terminal" ? original.checkPermissions : async input => original.kind === "shell" && input.command ? classifyBashPermission(input.command) : { type: "passthrough" },
      execute: async (input, context) => {
        if (disposed) throw new Error("Remote session resources were disposed.");
        checkRemoteCancellation(context.abortSignal);
        const owner = ownerFor(context);
        let observationWarning = "";
        const trackCommand = () => context.fileHistory?.trackCommand?.({
          background: true, signal: context.abortSignal,
          onObservationLimit: () => {
            observationWarning = "\nRemote workspace exceeds the scan limit. Shell changes cannot be fully tracked or automatically restored.";
          },
        });
        if (input.command && classifyBashPermission(input.command).type === "deny") throw new PilotDeckToolRuntimeError("permission_denied", "Dangerous command denied.");
        switch (original.name) {
          case "read_file": {
            if (isLocalRead(input.file_path, context)) {
              return original.execute(input, localReadContext(context));
            }
            const relative = pathOf(input.file_path), file = await workspace.read(relative, context.abortSignal);
            const cacheRoot = join(projectKey, ".pilotdeck", "remote-read"); await mkdir(cacheRoot, { recursive: true });
            const cache = await mkdtemp(join(cacheRoot, "file-"));
            // Linux names may contain backslashes, drive syntax or Windows device
            // names. Never interpret the remote path as a local cache pathname.
            const extension = posix.extname(relative);
            const filename = `content${/^\.[a-z0-9]{1,12}$/i.test(extension) ? extension : ""}`;
            const local = join(cache, filename);
            try {
              await writeFile(local, file.bytes, { mode: 0o600 });
              // Reuse local rendering, paging and validation. Relative display paths
              // keep continuation hints on the server, never in this temporary cache.
              const reader = createReadFileTool({ displayPath: relative });
              const readInput = { ...input, file_path: filename };
              const readContext = { ...localReadContext(context, cache), readFileState: new Map(), writeSnapshots: new Map() };
              const validation = await reader.validateInput?.(readInput, readContext);
              if (validation?.ok === false) throw new PilotDeckToolRuntimeError("invalid_tool_input", validation.issues.map(issue => issue.message).join(" "));
              const result = await reader.execute(validation?.ok ? validation.input ?? readInput : readInput, readContext);
              if (readContext.writeSnapshots.has(local)) snapshots.set(`${context.sessionId}:${relative}`, file.version);
              return { ...result, data: { ...(typeof result.data === "object" ? result.data : {}), filePath: posix.join(workspace.location.rootPath, relative), version: file.version } };
            } finally { await rm(cache, { recursive: true, force: true }); }
          }
          case "write_file": case "edit_file": return mutate(input, context);
          case "edit_notebook": return mutate(input, context, true);
          case "glob": {
            const absolute = posix.isAbsolute(input.pattern);
            const extracted = absolute ? extractGlobBaseDirectory(input.pattern, posix) : undefined;
            const base = pathOf(extracted?.baseDir ?? input.path ?? ".");
            const patternText = extracted?.relativePattern ?? input.pattern;
            const pattern = globPatternToRegExp(patternText);
            const result = await workspace.call<{ entries: { path: string }[] }>("fs.scan", { path: base }, { signal: context.abortSignal });
            const matches = result.entries.map(e => e.path).filter(p => pattern.test(patternText.includes("/") ? posix.relative(base, p) : posix.basename(p))).sort();
            const files = matches.slice(0, Math.max(0, input.limit ?? 1000)), truncated = files.length < matches.length;
            return { ...output(formatGlobResult(files, matches.length, truncated, input.limit), { files, count: matches.length, truncated }), metadata: { truncated } };
          }
          case "grep": {
            if (isLocalRead(input.path, context)) return original.execute(input, localReadContext(context));
            if (input.multiline || input.context || input["-A"] || input["-B"] || input["-C"]) throw new Error("Remote grep does not support multiline/context options yet; use an available remote search command through bash.");
            const query = `${input["-i"] ? "(?i)" : ""}${input.pattern}`;
            const result = await workspace.call<{ entries: { path: string; line: number; text: string }[] }>("fs.search", { path: pathOf(input.path ?? "."), query }, { signal: context.abortSignal });
            const glob = input.glob ? globPatternToRegExp(input.glob) : undefined;
            const types: Record<string, string[]> = { js: ["js", "jsx", "mjs", "cjs"], ts: ["ts", "tsx", "mts", "cts"], py: ["py", "pyi"], rust: ["rs"], go: ["go"], json: ["json"], html: ["html", "htm"], css: ["css"], md: ["md", "mdx"], sh: ["sh", "bash", "zsh"] };
            if (input.type && !types[input.type]) throw new Error("Unsupported remote file type filter; use glob instead.");
            const entries = result.entries.filter(e => (!glob || glob.test(e.path) || (!input.glob.includes("/") && glob.test(posix.basename(e.path)))) && (!input.type || types[input.type].includes(e.path.split(".").at(-1)!)));
            const mode = input.output_mode ?? "files_with_matches";
            const counts = new Map<string, number>(); for (const e of entries) counts.set(e.path, (counts.get(e.path) ?? 0) + 1);
            const lines = mode === "files_with_matches" ? [...counts.keys()] : mode === "count" ? [...counts].map(([path, count]) => `${path}:${count}`) : entries.map(e => `${e.path}:${input["-n"] === false ? "" : `${e.line}:`}${e.text}`);
            const offset = Math.max(0, input.offset ?? 0), limit = input.head_limit === 0 ? lines.length : Math.max(1, input.head_limit ?? 250);
            return output(lines.slice(offset, offset + limit).join("\n"), { files: [...counts.keys()], count: entries.length, truncated: offset + limit < lines.length });
          }
          case "bash": {
            // Observation failure does not end the remote process. Transfer the
            // lease to its ID so reconciliation can finish the checkpoint on exit.
            const release = inspection(input.command) ? undefined : await trackCommand();
            let processId: string | undefined;
            starting++;
            try {
              checkRemoteCancellation(context.abortSignal);
              if (disposed) throw new Error("Remote session resources were disposed.");
              const result = await workspace.run(owner, input.command, {
                timeoutMs: input.timeout, signal: context.abortSignal,
                onCancel: id => requestStop(owner, id),
                onSpawn: id => { processId = id; remember(owner, id, release); },
              });
              await settle(result.processId);
              if (context.abortSignal?.aborted) throw new PilotDeckToolRuntimeError("tool_aborted", "Remote command cancelled.", result);
              if (result.exitCode !== 0) throw new PilotDeckToolRuntimeError("tool_execution_failed", `Remote command exited with code ${result.exitCode}.\n${result.stderr || result.stdout}${observationWarning}`, { command: input.command, ...result });
              return output(`exitCode=${result.exitCode}${result.truncated ? " output_truncated=true" : ""}\n${result.stdout}${result.stderr}${observationWarning}`, result);
            } catch (error) {
              if (!processId) await failedStart(error, owner, release, context.abortSignal);
              else if (String(error).includes("PROCESS_GONE:")) await settle(processId);
              else if (!context.abortSignal?.aborted) keepStopHandler(owner, processId, context.abortSignal);
              checkRemoteCancellation(context.abortSignal);
              throw error;
            } finally { starting--; }
          }
          case "task_list": {
            const result = await workspace.call("process.list", { owner }, { signal: context.abortSignal });
            for (const p of result.processes) if (p.status === "running") remember(owner, p.id);
            const tasks = result.processes.map((p: any) => ({ taskId: p.id, pid: p.pid, startedAt: p.startedAt, kind: p.kind, status: p.status === "running" ? "running" : p.exitCode === 0 ? "completed" : "failed", exitCode: p.exitCode }));
            return output(JSON.stringify({ tasks }), { tasks });
          }
          case "task_stop": {
            await awaitWithAbort(context.abortSignal, () => workspace.close(owner, input.taskId));
            const result = await workspace.observe(owner, input.taskId, 0, 0, 1000, context.abortSignal);
            if (result.status === "exited") await settle(input.taskId);
            return output(result.status === "exited" ? `Stopped ${input.taskId}` : `Stop requested for ${input.taskId}. Check task_list to confirm exit.`);
          }
          case "task_wait": case "task_output": {
            const started = Date.now(), waiting = original.name === "task_wait";
            const timeout = input.timeoutMs ?? 600_000;
            if (waiting && (!Number.isSafeInteger(timeout) || timeout < 0 || timeout > 600_000)) throw new PilotDeckToolRuntimeError("invalid_tool_input", "timeoutMs must be between 0 and 600000.");
            const offset = input.offset ?? 0;
            if (!Number.isSafeInteger(offset) || offset < 0) throw new PilotDeckToolRuntimeError("invalid_tool_input", "offset must be a non-negative integer.");
            if (input.maxBytes !== undefined && (!Number.isSafeInteger(input.maxBytes) || input.maxBytes < 1)) throw new PilotDeckToolRuntimeError("invalid_tool_input", "maxBytes must be a positive integer.");
            const maxBytes = Math.max(1, Math.min(200_000, input.maxBytes ?? 200_000));
            const read = async (nextOffset: number, budget: number, waitMs = 0) => {
              if (context.abortSignal?.aborted) throw new PilotDeckToolRuntimeError("tool_aborted", "Remote task wait cancelled.");
              try {
                const page = await workspace.observeOutput(owner, input.taskId, nextOffset, budget, waitMs, waiting, context.abortSignal);
                // A restored conversation can resume a task by ID without listing it first.
                if (page.status === "running") remember(owner, input.taskId);
                return page;
              } catch (error) {
                if (String(error).includes("PROCESS_GONE:")) await settle(input.taskId);
                checkRemoteCancellation(context.abortSignal);
                throw error;
              }
            };
            // Waiting observes status without consuming output. Read the requested
            // slice afterwards, just like the local task runtime, so a small page
            // never advances past bytes that were not delivered to the caller.
            let result = await read(offset, 0);
            while (waiting && result.status === "running" && Date.now() - started < timeout) {
              result = await read(offset, 0, Math.max(0, Math.min(1000, timeout - (Date.now() - started))));
            }
            if (result.status === "exited") await settle(input.taskId);
            let nextOffset = offset, bytes = 0, truncated = false;
            const chunks: Buffer[] = [];
            do {
              result = await read(nextOffset, maxBytes - bytes);
              const chunk = Buffer.from(result.output.data, "base64");
              chunks.push(chunk); bytes += chunk.length;
              nextOffset = result.output.nextOffset;
              truncated ||= result.output.truncated;
            } while (result.output.hasMore && bytes < maxBytes);
            if (result.status === "exited") await settle(input.taskId);
            if (context.abortSignal?.aborted) throw new PilotDeckToolRuntimeError("tool_aborted", "Remote task wait cancelled.");
            const text = Buffer.concat(chunks).toString("utf8");
            const data: TaskOutputResult = { taskId: input.taskId, status: result.status === "exited" ? (result.exitCode === 0 ? "completed" : "failed") : "running", content: text, exitCode: result.exitCode, nextOffset, totalBytes: result.output.totalBytes, truncated };
            if (waiting) {
              const waited: TaskWaitResult = { ...data, waitedMs: Date.now() - started, timedOut: result.status === "running" };
              return output(formatTaskWaitText(waited, offset), waited);
            }
            return output(formatTaskOutputText(data, offset), data);
          }
          case "terminal": case "task_create": {
            const terminal = original.name === "terminal";
            if (terminal) validateTerminalInput(input);
            owners.add(owner);
            let id = input.terminal_id as string | undefined;
            if (!id) {
              const release = input.lifecycle === "finite" ? await trackCommand() : undefined;
              starting++;
              try {
                checkRemoteCancellation(context.abortSignal);
                if (disposed) throw new Error("Remote session resources were disposed.");
                id = (await workspace.spawn(owner, input.command, terminal, undefined, context.abortSignal, terminal ? undefined : basename(projectKey), true)).processId;
                remember(owner, id, release);
              } catch (e) { await failedStart(e, owner, release, context.abortSignal); checkRemoteCancellation(context.abortSignal); throw e; }
              finally { starting--; }
            } else if (!input.close && !input.is_input && input.command !== "") {
              throw new Error("Existing terminals require is_input=true to send input.");
            }
            if (!terminal && context.abortSignal?.aborted) {
              requestStop(owner, id);
              checkRemoteCancellation(context.abortSignal);
            }
            if (!terminal) return output(`taskId=${id} status=running${observationWarning}`, { taskId: id, status: "running" });
            const cancel = () => requestStop(owner, id!); context.abortSignal?.addEventListener("abort", cancel, { once: true });
            if (context.abortSignal?.aborted) cancel();
            try {
              // Typing and closing are never replayed. Cancellation closes the
              // selected terminal even while waiting for its input receipt.
              if (input.terminal_id && input.close) {
                await awaitWithAbort(context.abortSignal, () => workspace.close(owner, id!));
              } else if (input.terminal_id && input.is_input) {
                await awaitWithAbort(context.abortSignal, () => workspace.call("process.input", {
                  owner, processId: id, data: Buffer.from(input.command).toString("base64"),
                }, { signal: context.abortSignal }));
              }
              const result = await processRead(owner, id, input.wait_ms ?? 1000, input.offset, context.abortSignal);
              const data = { terminal_id: id, status: result.status, exitCode: result.exitCode, output: result.text,
                nextOffset: result.nextOffset, hasMore: result.stdout.hasMore || result.stderr.hasMore, truncated: result.stdout.truncated || result.stderr.truncated };
              return output(`terminal_id=${id} status=${result.status} nextOffset=${data.nextOffset}\n${result.text}${observationWarning}`, data);
            } catch (error) {
              checkRemoteCancellation(context.abortSignal);
              if (error instanceof RemoteOperationError) keepStopHandler(owner, id, context.abortSignal);
              throw error;
            } finally { context.abortSignal?.removeEventListener("abort", cancel); }
          }
        }
        throw new Error("Remote tool not implemented.");
      },
    };
    registry.unregister(original.name); registry.register(tool);
  }
  let polling = false;
  const poll = async () => {
    if (polling) return; polling = true;
    try {
      for (const [id, owner] of stopping) requestStop(owner, id);
      for (const [operationId, start] of unresolved) await reconcile(operationId, start);
      if (disposed) {
        // Retiring a session must not strand a checkpoint writer lease. Stop only
        // finite writers; interactive shells and services retain detach semantics.
        for (const [id, owner] of processOwners) {
          if (!releases.has(id)) continue;
          try {
            await workspace.close(owner, id);
            if ((await workspace.observe(owner, id, 0, 0, 0)).status === "exited") await settle(id);
          } catch (error) { if (String(error).includes("PROCESS_GONE:")) await settle(id); }
        }
        return;
      }
      for (const owner of owners) {
        // A list obtained before a concurrent spawn cannot settle its lease.
        const observed = [...processOwners].filter(([, value]) => value === owner);
        const result = await workspace.call("process.list", { owner });
        // A successful list is authoritative, including after a Worker restart.
        // A failed request must never be mistaken for an empty process table.
        const present = new Set(result.processes.map((p: { id: string }) => p.id));
        for (const [id] of observed) if (!present.has(id)) await settle(id);
        for (const p of result.processes) { if (p.status === "exited") await settle(p.id); else remember(owner, p.id); }
        if (![...processOwners.values()].includes(owner)) owners.delete(owner);
      }
    } catch { /* A disconnect leaves leases unresolved; a reconnect reconciles by process ID. */ }
    finally {
      polling = false;
      if (disposed && !starting && !releases.size && !unresolved.size && !stopping.size) {
        for (const remove of stopHandlers.values()) remove();
        stopHandlers.clear();
        clearInterval(keepAlive);
        releaseConnection();
      }
    }
  };
  const keepAlive = setInterval(poll, 2000);
  keepAlive.unref();
  const dispose = () => { if (disposed) return; disposed = true; void poll(); };
  return Object.assign(dispose, { activeCount: () => disposed ? 0 : processOwners.size + unresolved.size });
}
