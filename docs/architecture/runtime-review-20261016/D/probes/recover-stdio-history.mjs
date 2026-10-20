import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const sourceRun = process.env.D_STDIO_RECOVERY_SOURCE ?? "stdio-permission-five-modes";
assert(/^[a-z0-9-]+$/.test(sourceRun));
const source = resolve(here, "../artifacts", sourceRun);
const builtinRecovery = process.env.D_STDIO_RECOVERY_BUILTIN === "1";
const modes = process.env.D_STDIO_RECOVERY_CASE ? [process.env.D_STDIO_RECOVERY_CASE] : ["allow", "ask abort"];
assert(modes.every(mode => ["allow", "ask abort"].includes(mode)));
const runName = process.env.D_STDIO_RECOVERY_RUN ?? "stdio-history-recovery";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
const load = path => import(pathToFileURL(resolve(root, path)));
if (process.argv[2] === "--case") {
  const mode = process.argv[3];
  assert(["allow", "ask abort"].includes(mode));
  const directory = resolve(output, mode.replaceAll(" ", "-"));
  const { rows } = JSON.parse(await readFile(resolve(source, "summary.json"), "utf8"));
  const previous = rows.find(row => row.mode === mode);
  const originalText = await readFile(previous.transcriptPath, "utf8");
  const original = originalText.trim().split("\n").map(JSON.parse);
  const { createLocalGateway } = await load("src/cli/createLocalGateway.ts");
  const { createAgentProjectSessionStorage } = await load("src/session/storage/ProjectSessionStorage.ts");
  const { DEFAULT_MODEL_CAPABILITIES } = await load("src/model/protocol/capabilities.ts");
  const { ContextStore, validateToolProjection } = await load("src/agent/runtime/context/ContextStore.ts");
  const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
  const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
  const options = { projectRoot: directory, pilotHome: directory, sessionId: "tcp-deployment-session" };
  await writeFile(resolve(directory, "pilotdeck.yaml"), await readFile(resolve(previous.root, "pilotdeck.yaml")));
  const seed = createAgentProjectSessionStorage(options);
  await mkdir(dirname(seed.transcriptPath), { recursive: true });
  assert(!existsSync(seed.transcriptPath));
  await writeFile(seed.transcriptPath, originalText);
  await writeFile(resolve(directory, "before.entries.json"), JSON.stringify(original, null, 2) + "\n");
  await seed.dispose();
  let modelRequests = 0;
  let toolExecutions = 0;
  const capturedModelRequests = [];
  const toolRuntimeCalls = [];
  const { ToolRuntime } = await load("src/tool/execution/ToolRuntime.ts");
  const originalExecute = ToolRuntime.prototype.execute;
  if (builtinRecovery) ToolRuntime.prototype.execute = function(call, context) {
    toolRuntimeCalls.push(structuredClone(call));
    return originalExecute.call(this, call, context);
  };
  const model = {
    async *stream(request) {
      modelRequests++;
      if (builtinRecovery) capturedModelRequests.push(structuredClone(request));
      yield { type: "request_started", provider: request.provider, model: request.model };
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: "Recovery control complete." };
      yield { type: "message_end", finishReason: "stop" };
    },
    async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({ input: ["text"] }), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({ projectRoot: directory, pilotHome: directory, permissionMode: "default",
    env: { PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio", PILOTDECK_AGENT_LOOP_SIDECAR_PATH: resolve(here, "permission-stdio-bootstrap.ts"),
      D_STDIO_DIRECTORY: directory, D_STDIO_SOURCE_ROOT: root },
    __testModelFactory: () => model,
    extraTools: builtinRecovery ? [] : [{ name: "host_probe", description: "Recovery must not execute", kind: "custom", inputSchema: { type: "object" },
      isReadOnly: () => false, isConcurrencySafe: () => false,
      execute: async () => { toolExecutions++; return { content: [] }; } }],
  });
  const events = [];
  let callerError = null;
  const turnId = "stdio-history-recovery-turn";
  try {
    for await (const event of local.gateway.submitTurn({ sessionKey: options.sessionId, channelKey: "test", projectKey: directory,
      message: "Continue after restarting the Gateway.", runId: turnId, timeoutMs: 5000 })) events.push(event);
  } catch (error) { callerError = { code: error.code ?? null, message: error.message }; }
  finally { await local.dispose(); ToolRuntime.prototype.execute = originalExecute; }
  const storage = createAgentProjectSessionStorage(options);
  try {
    const { entries } = await storage.restore();
    assert.deepEqual(entries.slice(0, original.length), original);
    assert.equal(await readFile(previous.transcriptPath, "utf8"), originalText);
    const resultMessages = entries.filter(entry => entry.type === "tool_result_message");
    const receiptQueries = [];
    for (const entry of resultMessages) {
      assert((await storage.transcript.queryCommitEntries(entry.runtimeCommit.operationId)).some(found => found.entryId === entry.entryId));
      receiptQueries.push({ entryId: entry.entryId, sequence: entry.sequence, runtimeCommit: entry.runtimeCommit });
    }
    let replayError = null;
    let constructorError = null;
    const messages = replayTranscriptEntries(entries).messages;
    try { validateToolProjection(messages); } catch (error) { replayError = error.message; }
    try { new ContextStore(messages); } catch (error) { constructorError = error.message; }
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: options.sessionId, transcript: storage.transcript, restoredEntries: entries });
    const starts = entries.filter(entry => entry.type === "agent_loop_operation_started");
    const operations = starts.map(start => {
      const recovery = ledger.recover(start);
      return { turnId: start.turnId, operationId: start.operationId, recovery,
        reconcile: recovery.state === "result_unknown" ? ledger.reconcile(recovery.unknown) ?? null : undefined };
    });
    const turns = entries.filter(entry => entry.type === "turn_result").map(entry => ({ turnId: entry.turnId, type: entry.result.type, errors: entry.result.errors }));
    const child = JSON.parse(await readFile(resolve(directory, "stdio-lifecycle.json"), "utf8"));
    const calls = (await readFile(resolve(directory, "stdio-module-calls.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
    assert.notEqual(child.pid, process.pid);
    assert.equal(child.exitCode, 0);
    assert.throws(() => process.kill(child.pid, 0), error => error.code === "ESRCH");
    const result = { mode, node: process.version, pid: process.pid, directory, originalPath: previous.transcriptPath,
      originalEntryCount: original.length, finalEntryCount: entries.length, originalPrefixUnchanged: true, originalSourceUnchanged: true,
      modelRequests, toolExecutions, builtinRecovery, toolRuntimeCalls, capturedModelRequests,
      events, callerError, child, executeCount: calls.filter(call => call.kind === "execute").length,
      receiptQueries, replayError, constructorError, operations, turns,
      originalEffect: await readFile(resolve(previous.root, builtinRecovery ? "builtin-effect.txt" : "effect-counter.txt"), "utf8").catch(() => builtinRecovery ? null : "0"),
      copiedWorkspaceEffect: builtinRecovery ? await readFile(resolve(directory, "builtin-effect.txt"), "utf8").catch(() => null) : undefined };
    await writeFile(resolve(directory, "after.entries.json"), JSON.stringify(entries, null, 2) + "\n");
    await writeFile(resolve(directory, "result.json"), JSON.stringify(result, null, 2) + "\n");
    assert.equal(toolExecutions, 0);
    if (builtinRecovery) assert.equal(toolRuntimeCalls.length, 0);
    assert.equal(result.executeCount, 1);
    assert.equal(callerError, null);
    if (mode === "allow") {
      assert.equal(modelRequests, 1);
      assert.equal(replayError, null);
      assert.equal(constructorError, null);
      assert.equal(turns.at(-1).type, "success");
    } else {
      assert.equal(modelRequests, 0);
      assert.match(replayError, /Unpaired tool result/);
      assert.match(constructorError, /Unpaired tool result/);
      assert.equal(turns.at(-1).type, "error");
      assert(events.some(event => event.type === "error" && event.code === "agent_invalid_state"));
    }
    console.log(JSON.stringify({ mode, pid: process.pid, childPid: child.pid, modelRequests, toolExecutions, replayError, turns: turns.map(turn => ({ turnId: turn.turnId, type: turn.type })) }, null, 2));
  } finally { await storage.dispose(); }
} else {
  assert(!existsSync(output), "Preserve recovery evidence.");
  await mkdir(output);
  const cases = [];
  for (const mode of modes) {
    const directory = resolve(output, mode.replaceAll(" ", "-"));
    await mkdir(directory);
    const env = { ...process.env };
    delete env.NODE_OPTIONS;
    const child = spawn(process.execPath, ["--import", "tsx", self, "--case", mode], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    const exit = new Promise((resolveExit, reject) => {
      child.once("error", reject);
      child.once("exit", (code, signal) => resolveExit({ code, signal }));
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", data => { stdout += data; });
    child.stderr.on("data", data => { stderr += data; });
    const timer = setTimeout(() => child.kill("SIGTERM"), 20000);
    const status = await exit;
    clearTimeout(timer);
    await writeFile(resolve(directory, "gateway.stdout.log"), stdout);
    await writeFile(resolve(directory, "gateway.stderr.log"), stderr);
    cases.push({ mode, pid: child.pid, ...status });
    assert.equal(status.code, 0, stderr || stdout);
  }
  const report = { node: process.version, pid: process.pid, sourceRun, builtinRecovery,
    method: builtinRecovery ? "Fresh independent Gateway with exact builtin sidecar-restart history copy; production stdio CLI new turn; captured actual model requests and delegated ToolRuntime observer" : "Fresh independent Gateway per case; exact original-history copy seeded into D-only storage; production stdio CLI new turn, healthy allow control and original duplicate abort case", cases };
  await writeFile(resolve(output, "summary.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
