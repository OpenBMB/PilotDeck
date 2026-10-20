import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const recoveryCase = process.env.D_DIRECT_RECOVERY_CASE ?? "incomplete";
assert(["incomplete", "unknown-default", "unknown-ledger-query"].includes(recoveryCase));
const unknownCase = recoveryCase !== "incomplete";
const output = resolve(here, "../artifacts", unknownCase ? "direct-builtin-" + recoveryCase : "direct-crash-operation-retry");
assert(!existsSync(output));
await mkdir(output);
const load = path => import(pathToFileURL(resolve(root, path)));
const baseline = unknownCase
  ? JSON.parse(await readFile(resolve(here, "../artifacts/builtin-write-process-restart/allow/result.json"), "utf8"))
  : JSON.parse(await readFile(resolve(here, "../artifacts/host-crash-after-native-write/fresh-process-query.json"), "utf8"));
const caseRoot = unknownCase ? baseline.root : baseline.caseRoot;
const effectPath = unknownCase ? resolve(caseRoot, "builtin-effect.txt")
  : JSON.parse(await readFile(resolve(here, "../artifacts/host-crash-after-native-write/barrier.json"), "utf8")).entry.path;
const original = await readFile(baseline.transcriptPath, "utf8");
const entries = original.trim().split("\n").map(JSON.parse);
const start = entries.find(entry => entry.type === "agent_loop_operation_started" && entry.operationId === "tcp-deployment-run");
const {JsonlTranscriptWriter} = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const {createAgentLoopSidecarRuntimeFactory, createTcpAgentLoopSidecarConnectionFactory, createSidecarModuleComposition} = await load("src/agent/index.ts");
const {createDefaultPermissionContext} = await load("src/permission/index.ts");
const writer = new JsonlTranscriptWriter({path: baseline.transcriptPath});
const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: writer, restoredEntries: entries});
const ledgerCalls = [];
const reconciliations = [];
const delegatingLedger = Object.fromEntries(["recover", "start", "accept", "terminal", "resultUnknown", "reconcile"].map(name => [name, (...args) => {
  const record = {method: name, args: structuredClone(args)};
  ledgerCalls.push(record);
  const value = ledger[name](...args);
  if (value && typeof value.then === "function") return value.then(result => {record.result = structuredClone(result); return result;});
  record.result = structuredClone(value);
  return value;
}]));
const env = {...process.env, D_PROCESS_COMMIT_RECEIPTS: "1"};
delete env.NODE_OPTIONS;
const child = spawn(process.execPath, ["--import", "tsx", resolve(here, "sidecar-process-restart.mjs"), "--child", "D-direct-crash-retry", "0"],
  {cwd: root, env, stdio: ["ignore", "pipe", "pipe", "ipc"]});
const lifecycle = [];
const exit = new Promise((resolveExit, reject) => {
  child.once("error", reject);
  child.once("exit", (code, signal) => {const status = {pid: child.pid, code, signal}; lifecycle.push({kind: "exit", ...status}); resolveExit(status);});
});
let stdout = "";
let stderr = "";
child.stdout.on("data", bytes => {stdout += bytes;});
child.stderr.on("data", bytes => {stderr += bytes;});
const ready = new Promise((resolveReady, reject) => {
  child.on("message", message => {lifecycle.push(message); if (message.kind === "ready") resolveReady(message.address);});
  exit.then(status => reject(new Error("Child exited before ready: " + JSON.stringify(status))), reject);
});
const timer = setTimeout(() => child.kill("SIGKILL"), 15000);
const wire = [];
const events = [];
let callerError = null;
let modelCalls = 0;
let toolCalls = 0;
let status;
try {
  const address = await ready;
  const connect = createTcpAgentLoopSidecarConnectionFactory({...address, connectTimeoutMs: 1000});
  const factory = createAgentLoopSidecarRuntimeFactory({transportContext: {operationLedger: delegatingLedger},
    ...(recoveryCase === "unknown-ledger-query" ? {reconcileResultUnknown: async input => {
      const result = await delegatingLedger.reconcile(input);
      reconciliations.push({input: structuredClone(input), result: result ?? null});
      return result;
    }} : {}),
    connect: async input => {
      const connection = await connect(input);
      return {
        async send(message) {wire.push({direction: "send", kind: message.kind, method: message.method}); await connection.send(message);},
        async *receive() {for await (const message of connection.receive()) {wire.push({direction: "receive", message: structuredClone(message)}); yield message;}},
        close: reason => connection.close(reason),
      };
    }});
  const runner = factory({config: {agentLoop: {preset: "legacy"}, provider: "host", model: "model", cwd: caseRoot,
    permissionMode: "default", permissionContext: createDefaultPermissionContext({cwd: caseRoot, canPrompt: false})},
    sidecarModules: createSidecarModuleComposition({model: {
      async prepare({request}) {modelCalls++; return {request, provider: request.provider, model: request.model};},
      async *stream() {modelCalls++;},
    }, toolExecution: {list: () => [], executeAll: async () => {toolCalls++; return [];}}})});
  try {
    const iterator = runner.run({turn: {sessionId: start.sessionId, turnId: start.turnId, messages: []},
      execution: {identity: {runId: start.runId, operationId: start.operationId}}});
    while (true) {const next = await iterator.next(); if (next.done) break; events.push(next.value);}
  } catch (error) {callerError = {name: error.name, code: error.code ?? null, message: error.message};}
} finally {
  await writer.close();
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  status = await exit;
  clearTimeout(timer);
  await writeFile(resolve(output, "child.stdout.log"), stdout);
  await writeFile(resolve(output, "child.stderr.log"), stderr);
  const report = {node: process.version, pid: process.pid, childPid: child.pid, status, lifecycle, wire, ledgerCalls, events,
    callerError, modelCalls, toolCalls, recoveryCase, reconciliations, originalIdentity: start, oldState: ledger.recover(start),
    transcriptPath: baseline.transcriptPath, effectPath,
    originalTranscriptUnchanged: await readFile(baseline.transcriptPath, "utf8") === original,
    fileEffect: await readFile(effectPath, "utf8"),
    method: "Public M17 runner with production ledger restored from actual Host/sidecar crash history; independent production TCP sidecar/default factory; no Gateway/Session wrapper; optional callback delegates only production ledger query"};
  await writeFile(resolve(output, "before.transcript.jsonl"), original);
  await writeFile(resolve(output, "result.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({pid: process.pid, childPid: child.pid, status, callerError, sent: wire.filter(record => record.direction === "send"),
    ledgerCalls: ledgerCalls.map(record => record.method), modelCalls, toolCalls, oldState: report.oldState,
    originalTranscriptUnchanged: report.originalTranscriptUnchanged}, null, 2));
  assert.equal(report.originalTranscriptUnchanged, true);
}
assert.deepEqual(callerError, {name: "Error", code: null, message: unknownCase
  ? "A recovered sidecar operation has an unknown terminal and cannot be safely re-executed."
  : "A recovered sidecar operation is incomplete and cannot be safely re-executed."});
assert.deepEqual(wire.filter(record => record.direction === "send").map(record => record.method), ["hello", "capabilities"]);
assert.deepEqual(ledgerCalls.map(record => record.method), recoveryCase === "unknown-ledger-query" ? ["recover", "reconcile"] : ["recover"]);
assert.equal(ledgerCalls[0].result.state, unknownCase ? "result_unknown" : "incomplete");
assert.equal(reconciliations.length, recoveryCase === "unknown-ledger-query" ? 1 : 0);
if (reconciliations.length) assert.equal(reconciliations[0].result, null);
assert.equal(lifecycle.filter(record => record.kind === "execute").length, 0);
assert.equal(modelCalls, 0);
assert.equal(toolCalls, 0);
assert.equal(status.code, 0);
assert.throws(() => process.kill(child.pid, 0), error => error.code === "ESRCH");
