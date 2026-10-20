import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const run = process.env.D_HOST_RETRY_RUN ?? "host-crash-original-run-retry";
assert(/^[a-z0-9-]+$/.test(run));
const output = resolve(here, "../artifacts", run);
const crash = resolve(here, "../artifacts/host-crash-after-native-write");
const baseline = JSON.parse(await readFile(resolve(crash, "fresh-process-query.json"), "utf8"));
const barrier = JSON.parse(await readFile(resolve(crash, "barrier.json"), "utf8"));
const projectRoot = baseline.caseRoot;
const registryPath = resolve(projectRoot, "runs/registry.json");
const reference = {sessionKey: "tcp-deployment-session", projectKey: projectRoot, runId: "tcp-deployment-run"};
const load = path => import(pathToFileURL(resolve(root, path)));
const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");

if (process.argv[2] === "--query") {
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const result = JSON.parse(await readFile(resolve(output, "result.json"), "utf8"));
  const before = await readFile(baseline.transcriptPath, "utf8");
  assert.equal(before, await readFile(resolve(output, "before.transcript.jsonl"), "utf8"));
  assert.equal(await readFile(registryPath, "utf8"), await readFile(resolve(output, "before.registry.json"), "utf8"));
  const {FileRunRegistry} = await load("src/gateway/run/RunRegistry.ts");
  const registry = new FileRunRegistry(registryPath);
  const record = await registry.get(reference);
  assert.equal(record.state, "interrupted");
  assert.equal(record.ownerPid, baseline.hostPid);
  assert.equal(record.result, undefined);
  const events = await registry.events(reference);
  assert.deepEqual(result.exactRetry.events, events.map(item => item.event));
  assert.equal(events.length, 5);
  assert.equal(result.exactRetry.callerError, null);
  assert(!result.exactRetry.events.some(event => event.type === "turn_completed" || event.type === "error"));
  assert.equal(result.conflictingRetry.events.length, 1);
  assert.equal(result.conflictingRetry.events[0].code, "conflict");
  assert.equal(result.conflictingRetry.callerError, null);
  assert.deepEqual(result.beforeRun, result.afterRun);
  assert.deepEqual(result.reattach, result.beforeRun);
  assert.equal(result.modelRequests, 0);
  assert.equal(result.toolRuntimeCalls, 0);
  assert.equal(result.permissionDecisions, 0);
  assert.equal(result.sessionProvider.bindings.length, 0);
  assert.equal(result.sessionProvider.writes.length, 0);
  assert(!existsSync(resolve(output, "stdio-lifecycle.json")));
  const storage = createAgentProjectSessionStorage({projectRoot, pilotHome: projectRoot, sessionId: reference.sessionKey});
  try {
    const {entries} = await storage.restore();
    const ledger = new SessionAgentLoopOperationLedger({sessionId: reference.sessionKey, transcript: storage.transcript, restoredEntries: entries});
    const start = entries.find(entry => entry.type === "agent_loop_operation_started" && entry.operationId === reference.runId);
    assert.deepEqual(ledger.recover(start), {state: "incomplete"});
    const assistant = entries.find(entry => entry.type === "assistant_message" && entry.turnId === reference.runId);
    assert((await storage.transcript.queryCommitEntries(assistant.runtimeCommit.operationId)).some(entry => entry.entryId === assistant.entryId));
    assert.equal(entries.filter(entry => entry.type === "turn_result" && entry.turnId === reference.runId).length, 0);
    assert.equal(entries.filter(entry => entry.type === "tool_result" || entry.type === "tool_result_message").length, 0);
  } finally {await storage.dispose();}
  assert.equal(await readFile(barrier.entry.path, "utf8"), "D builtin write effect\n");
  assert.throws(() => process.kill(result.pid, 0), error => error.code === "ESRCH");
  const report = {node: process.version, pid: process.pid, gatewayPid: result.pid,
    runState: record.state, ledgerState: "incomplete", exactRetryEventCount: events.length,
    lastReplayedEvent: events.at(-1).event.type, exactRetryTerminalOrErrorCount: 0,
    conflictCode: result.conflictingRetry.events[0].code, runGetEqualsReattach: true,
    modelRequests: 0, toolRuntimeCalls: 0, permissionDecisions: 0, sessionCreates: 0, sidecarStarted: false,
    transcriptUnchanged: true, registryUnchanged: true, assistantReceiptQueryable: true,
    fileEffect: "D builtin write effect\n",
    limitation: "Original native Gateway runId retry replays retained events without execution or old-operation reconciliation; not a direct M17 operation retry or general at-most-once guarantee"};
  await writeFile(target, JSON.stringify(report, null, 2) + "\n");
  assert.equal(await readFile(baseline.transcriptPath, "utf8"), before);
  console.log(JSON.stringify(report, null, 2));
} else {
  assert(!existsSync(output));
  await mkdir(output);
  const beforeText = await readFile(baseline.transcriptPath, "utf8");
  const beforeRegistry = await readFile(registryPath, "utf8");
  await writeFile(resolve(output, "before.transcript.jsonl"), beforeText);
  await writeFile(resolve(output, "before.registry.json"), beforeRegistry);
  const record = JSON.parse(beforeRegistry).records.find(item => item.runId === reference.runId);
  assert.equal(record.state, "interrupted");
  const request = {...JSON.parse(record.requestMaterial), runId: reference.runId};
  const {createLocalGateway} = await load("src/cli/createLocalGateway.ts");
  const {ToolRuntime} = await load("src/tool/execution/ToolRuntime.ts");
  const {PermissionRuntime} = await load("src/permission/decision/PermissionRuntime.ts");
  const {createAuditSessionProvider} = await import("./session-world-provider.mjs");
  const sessionProvider = createAuditSessionProvider(projectRoot, "workspace-write");
  let modelRequests = 0;
  let modelFactories = 0;
  let toolRuntimeCalls = 0;
  let permissionDecisions = 0;
  const originalExecute = ToolRuntime.prototype.execute;
  const originalDecide = PermissionRuntime.prototype.decide;
  ToolRuntime.prototype.execute = function(...args) {toolRuntimeCalls++; return originalExecute.apply(this, args);};
  PermissionRuntime.prototype.decide = function(...args) {permissionDecisions++; return originalDecide.apply(this, args);};
  const {DEFAULT_MODEL_CAPABILITIES} = await load("src/model/protocol/capabilities.ts");
  const model = {
    async *stream() {modelRequests++; throw new Error("D retry unexpectedly requested model stream");},
    async complete() {modelRequests++; throw new Error("D retry unexpectedly requested model completion");},
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({input: ["text"]}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({projectRoot, pilotHome: projectRoot, permissionMode: "default",
    sessionExecutionProvider: sessionProvider.provider, sessionExecutionStorageRoot: resolve(projectRoot, "session-worlds"),
    env: {PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio", PILOTDECK_AGENT_LOOP_SIDECAR_PATH: resolve(here, "permission-stdio-bootstrap.ts"),
      D_STDIO_DIRECTORY: output, D_STDIO_SOURCE_ROOT: root},
    __testModelFactory: () => {modelFactories++; return model;}});
  const submit = async input => {
    const events = [];
    let callerError = null;
    try {for await (const event of local.gateway.submitTurn(input)) events.push(event);}
    catch (error) {callerError = {code: error.code, message: error.message};}
    return {events, callerError};
  };
  let result;
  try {
    const beforeRun = await local.gateway.runGet(reference);
    const eventQuery = await local.gateway.runEvents(reference);
    const reattach = await local.gateway.runReattach(reference);
    const exactRetry = await submit(request);
    const conflictingRetry = await submit({...request, message: request.message + " Changed D retry."});
    result = {node: process.version, pid: process.pid, request, beforeRun, eventQuery, reattach,
      exactRetry, conflictingRetry, afterRun: await local.gateway.runGet(reference)};
  } finally {await local.dispose(); ToolRuntime.prototype.execute = originalExecute; PermissionRuntime.prototype.decide = originalDecide;}
  Object.assign(result, {modelRequests, modelFactories, modelCounterMeaning: "stream plus complete calls", toolRuntimeCalls, permissionDecisions,
    sessionProvider: sessionProvider.state, sidecarStarted: existsSync(resolve(output, "stdio-lifecycle.json")),
    transcriptUnchanged: await readFile(baseline.transcriptPath, "utf8") === beforeText,
    registryUnchanged: await readFile(registryPath, "utf8") === beforeRegistry,
    effect: await readFile(barrier.entry.path, "utf8")});
  await writeFile(resolve(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
  assert(result.transcriptUnchanged && result.registryUnchanged);
  console.log(JSON.stringify({pid: process.pid, exactRetryEvents: result.exactRetry.events.map(event => event.type),
    conflict: result.conflictingRetry.events, modelRequests, sessionCreates: sessionProvider.state.bindings.length,
    sidecarStarted: result.sidecarStarted, runState: result.afterRun.state}, null, 2));
}
