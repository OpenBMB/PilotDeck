import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const source = resolve(here, "../artifacts/host-crash-after-native-write");
const output = resolve(here, "../artifacts/host-crash-same-root-recovery");
const baseline = JSON.parse(await readFile(resolve(source, "fresh-process-query.json"), "utf8"));
const original = await readFile(resolve(source, "before-recovery.transcript.jsonl"), "utf8");
const oldEntries = original.trim().split("\n").map(JSON.parse);
const projectRoot = baseline.caseRoot;
const options = {projectRoot, pilotHome: projectRoot, sessionId: "tcp-deployment-session"};
const turnId = "host-crash-same-root-new-turn";
const load = path => import(pathToFileURL(resolve(root, path)));
const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const {replayTranscriptEntries} = await load("src/session/transcript/TranscriptReplay.ts");
const {ContextStore} = await load("src/agent/runtime/context/ContextStore.ts");
const barrier = JSON.parse(await readFile(resolve(source, "barrier.json"), "utf8"));
const effectPath = barrier.entry.path;
const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const summarize = async (storage, entries) => {
  const ledger = new SessionAgentLoopOperationLedger({sessionId: options.sessionId, transcript: storage.transcript, restoredEntries: entries});
  const operations = entries.filter(entry => entry.type === "agent_loop_operation_started").map(start => ({operationId: start.operationId, recovery: ledger.recover(start)}));
  const projection = replayTranscriptEntries(entries);
  let contextError = null;
  try {new ContextStore(projection.messages);} catch (error) {contextError = error.message;}
  const assistant = oldEntries.find(entry => entry.type === "assistant_message");
  const assistantReceiptFound = (await storage.transcript.queryCommitEntries(assistant.runtimeCommit.operationId)).some(entry => entry.entryId === assistant.entryId);
  const newTurn = entries.find(entry => entry.type === "turn_result" && entry.turnId === turnId);
  return {operations, contextError, projection, assistantReceiptFound,
    oldTurnResults: entries.filter(entry => entry.type === "turn_result" && entry.turnId === "tcp-deployment-run"),
    newTurn, newTurnReceiptFound: newTurn ? (await storage.transcript.queryCommitEntries(turnId + ":result")).some(entry => entry.entryId === newTurn.entryId) : false,
    toolResults: entries.filter(entry => entry.type === "tool_result" || entry.type === "tool_result_message")};
};

if (process.argv[2] === "--query") {
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const result = await readJson(resolve(output, "result.json"));
  const before = await readFile(baseline.transcriptPath, "utf8");
  const storage = createAgentProjectSessionStorage(options);
  try {
    const {entries} = await storage.restore();
    assert.deepEqual(entries.slice(0, oldEntries.length), oldEntries);
    assert.deepEqual(entries, await readJson(resolve(output, "after.entries.json")));
    const state = await summarize(storage, entries);
    assert.deepEqual(state.operations.find(operation => operation.operationId === "tcp-deployment-run").recovery, {state: "incomplete"});
    const current = state.operations.find(operation => operation.operationId === turnId);
    assert.equal(current.recovery.state, "terminal");
    assert.equal(current.recovery.resolution.outcome, "completed");
    assert.equal(state.newTurn.result.type, "success");
    assert(state.newTurnReceiptFound && state.assistantReceiptFound);
    assert.equal(state.oldTurnResults.length, 0);
    assert.equal(state.toolResults.length, 0);
    assert.equal(state.contextError, null);
    assert.equal(result.capturedModelRequests.length, 1);
    const visible = result.capturedModelRequests[0].messages.flatMap(message => message.content);
    assert.equal(visible.filter(block => block.type === "tool_call" || block.type === "tool_result").length, 0);
    assert(visible.some(block => block.type === "text" && block.text === "Use the host probe."));
    assert.equal(result.toolRuntimeCalls.length, 0);
    assert.equal(result.permissionDecisions.length, 0);
    assert.equal(result.sessionProvider.writes.length, 0);
    assert.equal(result.sessionProvider.bindings[0].storage.workspace, barrier.sessionProvider.bindings[0].storage.workspace);
    assert.equal(await readFile(effectPath, "utf8"), "D builtin write effect\n");
    assert.equal(result.child.exitCode, 0);
    for (const pid of [baseline.hostPid, baseline.child.pid, result.pid, result.child.pid]) assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
    const report = {node: process.version, pid: process.pid, gatewayPid: result.pid, sidecarPid: result.child.pid,
      projectRoot, sameWorkspace: true, originalPrefixUnchanged: true, oldOperation: "incomplete", oldTurnResultCount: 0,
      oldAssistantReceiptQueryable: true, oldToolCallVisibleToModel: false, toolResultCount: 0,
      newOperation: "completed", newTurn: "success", newTurnReceiptQueryable: true, modelRequests: 1,
      toolRuntimeCalls: 0, executeBatchCalls: 0, permissionDecisions: 0, providerWrites: 0,
      fileEffect: "D builtin write effect\n", projectionDiagnostics: state.projection.diagnostics,
      limitation: "Same-root new turn with deterministic no-tool model; old crashed operation remains incomplete; no same-operation retry or general at-most-once claim"};
    assert.equal(result.executeBatchCalls, 0);
    await writeFile(target, JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify(report, null, 2));
  } finally {await storage.dispose();}
  assert.equal(await readFile(baseline.transcriptPath, "utf8"), before);
} else {
  assert(!existsSync(output));
  assert.equal(await readFile(baseline.transcriptPath, "utf8"), original);
  assert.equal(await readFile(effectPath, "utf8"), "D builtin write effect\n");
  await mkdir(output);
  await writeFile(resolve(output, "before.transcript.jsonl"), original);
  const {createLocalGateway} = await load("src/cli/createLocalGateway.ts");
  const {DEFAULT_MODEL_CAPABILITIES} = await load("src/model/protocol/capabilities.ts");
  const {ToolRuntime} = await load("src/tool/execution/ToolRuntime.ts");
  const {PermissionRuntime} = await load("src/permission/decision/PermissionRuntime.ts");
  const {createAuditSessionProvider} = await import("./session-world-provider.mjs");
  const sessionProvider = createAuditSessionProvider(projectRoot, "workspace-write");
  const toolRuntimeCalls = [];
  const permissionDecisions = [];
  const capturedModelRequests = [];
  const originalExecute = ToolRuntime.prototype.execute;
  const originalDecide = PermissionRuntime.prototype.decide;
  ToolRuntime.prototype.execute = function(...args) {toolRuntimeCalls.push(structuredClone(args[0])); return originalExecute.apply(this, args);};
  PermissionRuntime.prototype.decide = async function(...args) {const value = await originalDecide.apply(this, args); permissionDecisions.push(value); return value;};
  const model = {
    async *stream(request) {
      capturedModelRequests.push(structuredClone(request));
      yield {type: "request_started", provider: request.provider, model: request.model};
      yield {type: "message_start", role: "assistant"};
      yield {type: "text_delta", text: "D same-root recovery observation."};
      yield {type: "message_end", finishReason: "stop"};
    },
    async complete() {return {role: "assistant", content: [], finishReason: "stop"};},
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({input: ["text"]}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({projectRoot, pilotHome: projectRoot, permissionMode: "default",
    sessionExecutionProvider: sessionProvider.provider, sessionExecutionStorageRoot: resolve(projectRoot, "session-worlds"),
    env: {PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio", PILOTDECK_AGENT_LOOP_SIDECAR_PATH: resolve(here, "permission-stdio-bootstrap.ts"),
      D_STDIO_DIRECTORY: output, D_STDIO_SOURCE_ROOT: root}, __testModelFactory: () => model});
  const events = [];
  let callerError = null;
  try {
    for await (const event of local.gateway.submitTurn({sessionKey: options.sessionId, channelKey: "test", projectKey: projectRoot,
      message: "Continue after the Host process crash.", runId: turnId, timeoutMs: 5000})) events.push(event);
  } catch (error) {callerError = {code: error.code, message: error.message};}
  finally {await local.dispose(); ToolRuntime.prototype.execute = originalExecute; PermissionRuntime.prototype.decide = originalDecide;}
  const storage = createAgentProjectSessionStorage(options);
  try {
    const {entries} = await storage.restore();
    const after = await readFile(baseline.transcriptPath, "utf8");
    const state = await summarize(storage, entries);
    const child = await readJson(resolve(output, "stdio-lifecycle.json"));
    const calls = (await readFile(resolve(output, "stdio-module-calls.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
    const result = {node: process.version, pid: process.pid, projectRoot, transcriptPath: storage.transcriptPath,
      originalPrefixUnchanged: after.startsWith(original), originalEntryCount: oldEntries.length, finalEntryCount: entries.length,
      capturedModelRequests, toolRuntimeCalls, permissionDecisions, sessionProvider: sessionProvider.state,
      events, callerError, child, executeCount: calls.filter(record => record.kind === "execute").length,
      executeBatchCalls: calls.filter(record => record.kind === "request" && record.call.payload?.operation === "execute_batch").length,
      effect: await readFile(effectPath, "utf8"), state};
    await writeFile(resolve(output, "after.entries.json"), JSON.stringify(entries, null, 2) + "\n");
    await writeFile(resolve(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
    assert(result.originalPrefixUnchanged);
    assert.equal(callerError, null);
    assert.equal(child.exitCode, 0);
    console.log(JSON.stringify({pid: process.pid, childPid: child.pid, modelRequests: capturedModelRequests.length,
      toolRuntimeCalls: toolRuntimeCalls.length, operations: state.operations.map(operation => ({operationId: operation.operationId, state: operation.recovery.state})),
      turn: state.newTurn?.result.type, effect: result.effect}, null, 2));
  } finally {await storage.dispose();}
}
