import { logCaughtError } from "../diagnostics/catchLog.js";
import { randomUUID } from "node:crypto";
import type { Dirent } from "node:fs";
import { chmod, cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { getPilotProjectChatDir } from "../../pilot/index.js";
import type { CanonicalContentBlock } from "../../model/index.js";
import { sanitizeSessionIdForPath } from "../storage/ProjectSessionStorage.js";
import { readCompactSnapshot } from "../transcript/CompactSnapshot.js";
import type { AgentTranscriptEntry } from "../transcript/TranscriptEntry.js";
import type { ProjectSessionForkInput, ProjectSessionForkPort, ProjectSessionForkResult } from "./ProjectSessionForkPort.js";
import { readTranscript } from "../transcript/TranscriptReader.js";
import { encodeTranscriptEntry } from "../transcript/TranscriptFormat.js";
import { validateSessionEventLog } from "../events/SessionEventLogValidation.js";
import { validateSessionDomainLog } from "../events/SessionDomainValidation.js";
import { readLoopPluginStateHistory } from "../plugins/LoopPluginStateHistory.js";
import { isDeepStrictEqual } from "node:util";
import { prepareSessionForkOperation, completeSessionForkOperation, querySessionForkOperation } from "./SessionForkOperation.js";

function isNotFoundError(error: unknown): boolean {
  return Boolean(
    error
      && typeof error === "object"
      && "code" in error
      && (error as { code?: unknown }).code === "ENOENT",
  );
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:25 pathExists", error, {  }, { expected: isNotFoundError(error) });
    if (isNotFoundError(error)) return false;
    throw error;
  }
}

function retargetAuxiliaryPath(path: string, sourceSessionDir: string, targetSessionDir: string): string {
  const absolutePath = resolve(path);
  const relativePath = relative(sourceSessionDir, absolutePath);
  if (relativePath === "" || relativePath.startsWith("..") || isAbsolute(relativePath)) {
    return path;
  }
  return resolve(targetSessionDir, relativePath);
}

function retargetRelativeSessionPath(path: string, sourceSafeId: string, targetSafeId: string): string {
  const parts = path.split(/[\\/]/);
  if (parts[0] !== sourceSafeId) return path;
  return [targetSafeId, ...parts.slice(1)].join("/");
}

function retargetContentBlock(
  block: CanonicalContentBlock,
  sourceSessionDir: string,
  targetSessionDir: string,
): CanonicalContentBlock {
  if (block.type === "tool_result_reference" || block.type === "media_reference") {
    return {
      ...block,
      path: retargetAuxiliaryPath(block.path, sourceSessionDir, targetSessionDir),
    };
  }
  return block;
}

function retargetTranscriptEntryAuxiliaryPaths(
  entry: AgentTranscriptEntry,
  sourceSessionDir: string,
  targetSessionDir: string,
): AgentTranscriptEntry {
  if (entry.type === "accepted_input") {
    return {
      ...entry,
      messages: entry.messages.map((message) => ({
        ...message,
        content: message.content.map((block) => retargetContentBlock(block, sourceSessionDir, targetSessionDir)),
      })),
    };
  }
  if (entry.type === "assistant_message" || entry.type === "tool_result_message" || entry.type === "durable_message") {
    return {
      ...entry,
      message: {
        ...entry.message,
        content: entry.message.content.map((block) => retargetContentBlock(block, sourceSessionDir, targetSessionDir)),
      },
    };
  }
  if (
    entry.type === "control_boundary" &&
    entry.boundary.kind === "compact" &&
    entry.boundary.subtype === "compact_boundary"
  ) {
    const snapshot = readCompactSnapshot(entry);
    if (snapshot) {
      return {
        ...entry,
        boundary: {
          ...entry.boundary,
          snapshot: {
            version: 1,
            messages: snapshot.map((message) => ({
              ...message,
              content: message.content.map((block) => retargetContentBlock(block, sourceSessionDir, targetSessionDir)),
            })),
          },
        },
      };
    }
  }
  return entry;
}

function retargetEntriesForNodeFork(
  entries: readonly AgentTranscriptEntry[],
  sourceSafeId: string,
  targetSafeId: string,
  sourceSessionDir: string,
  targetSessionDir: string,
): AgentTranscriptEntry[] {
  return entries.map((entry) => {
    const retargeted = retargetTranscriptEntryAuxiliaryPaths(entry, sourceSessionDir, targetSessionDir);
    if (retargeted.type !== "subagent_started") return retargeted;
    return {
      ...retargeted,
      transcriptRelativePath: retargetRelativeSessionPath(
        retargeted.transcriptRelativePath,
        sourceSafeId,
        targetSafeId,
      ),
    };
  });
}

async function retargetCopiedSubagentTranscripts(
  targetSubagentsDir: string,
  sourceSessionDir: string,
  targetSessionDir: string,
  transformEntry?: (entry: AgentTranscriptEntry) => AgentTranscriptEntry,
): Promise<boolean> {
  let complete = true;
  let entries: Dirent<string>[];
  try {
    entries = await readdir(targetSubagentsDir, { withFileTypes: true });
  } catch (error) {
    logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:138 retargetCopiedSubagentTranscripts", error, {  }, { expected: isNotFoundError(error) });
    if (isNotFoundError(error)) return false;
    throw error;
  }

  for (const entry of entries) {
    const path = join(targetSubagentsDir, entry.name);
    if (entry.isDirectory()) {
      if (!await retargetCopiedSubagentTranscripts(path, sourceSessionDir, targetSessionDir, transformEntry)) complete = false;
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith(".jsonl")) continue;
    const content = await readFile(path, "utf8");
    const rewritten = content
      .split(/\r?\n/)
      .map((line) => {
        if (!line.trim()) return line;
        let parsed: AgentTranscriptEntry;
        try { parsed = JSON.parse(line) as AgentTranscriptEntry; }
        catch (caughtError) {
          complete = false;
          logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:157 retargetCopiedSubagentTranscripts.rewritten", caughtError, {  }); return line; }
        const retargeted = retargetTranscriptEntryAuxiliaryPaths(parsed, sourceSessionDir, targetSessionDir);
        return JSON.stringify(transformEntry ? transformEntry(retargeted) : retargeted);
      })
      .join("\n");
    await writeFile(path, rewritten, "utf8");
  }
  return complete;
}

async function copySessionAuxDirs(sourceSessionDir: string, targetSessionDir: string, transformEntry?: (entry: AgentTranscriptEntry) => AgentTranscriptEntry): Promise<ProjectSessionForkResult["auxiliary"]> {
  const scopes: ProjectSessionForkResult["auxiliary"]["scopes"][number][] = [];
  let complete = true;
  for (const subdir of ["tool-results", "file-history", "subagents"] as const) {
    const source = join(sourceSessionDir, subdir);
    const target = join(targetSessionDir, subdir);
    if (!(await pathExists(source))) { scopes.push({ scope: subdir, status: "absent" }); continue; }
    await cp(source, target, { recursive: true, force: true });
    const retargeted = subdir !== "subagents"
      || await retargetCopiedSubagentTranscripts(target, sourceSessionDir, targetSessionDir, transformEntry);
    if (!retargeted) complete = false;
    scopes.push({ scope: subdir, status: "copied", ...(!retargeted ? { reason: "subagent_entry_retarget_incomplete" } : {}) });
  }
  return { completeness: complete ? "complete" : "incomplete", scopes };
}

/** Native JSONL fork transaction, including file-aware auxiliary artifacts. */
export const nodeProjectSessionForkPort: ProjectSessionForkPort = Object.freeze({
  prepareOperation: prepareSessionForkOperation,
  completeOperation: completeSessionForkOperation,
  queryOperation: querySessionForkOperation,
  async fork(input) {
    if (input.chatDir !== undefined && (typeof input.chatDir !== "string" || !isAbsolute(input.chatDir))) {
      throw new TypeError("Fork native chatDir must be an absolute directory");
    }
    const chatDir = input.chatDir === undefined ? getPilotProjectChatDir(input.projectRoot, input.pilotHome) : resolve(input.chatDir);
    const sourceSafeId = sanitizeSessionIdForPath(input.sourceSessionId);
    const targetSafeId = sanitizeSessionIdForPath(input.targetSessionId);
    const sourceSessionDir = resolve(chatDir, sourceSafeId);
    const targetSessionDir = resolve(chatDir, targetSafeId);
    const targetTranscriptPath = resolve(chatDir, `${targetSafeId}.jsonl`);
    const temporaryPath = resolve(chatDir, `.${targetSafeId}.${randomUUID()}.fork.tmp`);
    let recovery: ProjectSessionForkResult["recovery"];
    if (input.sourcePosition) {
      const source = await readTranscript(resolve(chatDir, `${sourceSafeId}.jsonl`));
      if (source.diagnostics.some(item => item.severity === "error")) throw new Error("Cannot fork an invalid session transcript");
      validateSessionEventLog(source.entries);
      validateSessionDomainLog(source.entries);
      if (source.entries.some(entry => entry.sessionId !== input.sourceSessionId)
        || !source.entries.some(entry => entry.entryId === input.sourcePosition!.entryId
          && entry.sequence === input.sourcePosition!.sequence)) throw new Error("Fork source position does not match original history");
      validateSessionEventLog(input.entries);
      validateSessionDomainLog(input.entries);
      if (input.entries.some(entry => entry.sessionId !== input.targetSessionId)) throw new Error("Fork target identity conflict");
      const sourceState = readLoopPluginStateHistory(source.entries, input.sourceSessionId, input.sourcePosition);
      const targetState = readLoopPluginStateHistory(input.entries, input.targetSessionId, input.sourcePosition);
      const restored = sourceState.status === "restored" && targetState.status === "restored"
        && sourceState.entryId === targetState.entryId && sourceState.sequence === targetState.sequence
        && isDeepStrictEqual(sourceState.snapshot.anchor, targetState.snapshot.anchor)
        && isDeepStrictEqual(sourceState.snapshot.state, targetState.snapshot.state);
      if (targetState.status === "restored" && !restored) throw new Error("Fork plugin state does not match the selected source history");
      if (input.entries.some(entry => entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory
        && entry.sequence > input.sourcePosition!.sequence)) throw new Error("Fork cannot carry plugin state saved after the source position");
      recovery = {
        history: { status: "restored", ...input.sourcePosition },
        plugins: restored ? { status: "restored", entryId: sourceState.entryId, sequence: sourceState.sequence }
          : { status: "unavailable", reason: sourceState.status === "unavailable" ? sourceState.reason : "plugin_state_not_carried" },
        files: { status: "unavailable", reason: "historical_files_unavailable" },
        world: { status: "unavailable", reason: "execution_state_unavailable" },
      };
    }

    if (await pathExists(targetTranscriptPath) || await pathExists(targetSessionDir)) {
      throw new Error(`Fork target session already exists: ${input.targetSessionId}`);
    }

    let createdTargetDir = false;
    try {
      await mkdir(chatDir, { recursive: true, mode: 0o700 });
      await mkdir(targetSessionDir, { recursive: false, mode: 0o700 });
      createdTargetDir = true;
      const auxiliary = await copySessionAuxDirs(sourceSessionDir, targetSessionDir, input.transformAuxiliaryEntry);
      const entries = retargetEntriesForNodeFork(
        input.entries,
        sourceSafeId,
        targetSafeId,
        sourceSessionDir,
        targetSessionDir,
      );
      const body = entries.map((entry) => `${encodeTranscriptEntry(entry)}\n`).join("");
      await writeFile(temporaryPath, body, { encoding: "utf8", mode: 0o600, flag: "wx" });
      await rename(temporaryPath, targetTranscriptPath);
      await chmod(chatDir, 0o700);
      return { auxiliary, ...(recovery ? { recovery } : {}) };
    } catch (error) {
      logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:210 nodeProjectSessionForkPort.fork", error, {  });
      await rm(temporaryPath, { force: true }).catch((caughtError: unknown) => { logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:211 nodeProjectSessionForkPort.fork", caughtError, {  }); return undefined; });
      if (createdTargetDir) await rm(targetSessionDir, { recursive: true, force: true }).catch((caughtError: unknown) => { logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:212 nodeProjectSessionForkPort.fork", caughtError, {  }); return undefined; });
      throw error;
    }
  },
});
