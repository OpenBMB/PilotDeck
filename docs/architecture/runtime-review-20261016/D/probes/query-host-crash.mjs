import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const run = process.env.D_HOST_CRASH_RUN ?? "host-crash-after-native-write";
assert(/^[a-z0-9-]+$/.test(run));
const output = resolve(here, "../artifacts", run);
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const load = path => import(pathToFileURL(resolve(root, path)));
const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const {replayTranscriptEntries} = await load("src/session/transcript/TranscriptReplay.ts");
const {ContextStore, validateCompletedToolProjection} = await load("src/agent/runtime/context/ContextStore.ts");
const {queryRuntimeTrace} = await load("src/agent/runtime/observation/TraceStore.ts");
const supervisor = JSON.parse(await readFile(resolve(output, "supervisor.json"), "utf8"));
const barrier = JSON.parse(await readFile(resolve(output, "barrier.json"), "utf8"));
const caseRoot = resolve(output, "../", supervisor.hostRun, "allow");
const storage = createAgentProjectSessionStorage({projectRoot: caseRoot, pilotHome: caseRoot, sessionId: "tcp-deployment-session"});
const original = await readFile(storage.transcriptPath, "utf8");
try {
  const {entries} = await storage.restore();
  const counts = Object.fromEntries([...new Set(entries.map(entry => entry.type))].map(type => [type, entries.filter(entry => entry.type === type).length]));
  assert.equal(counts.agent_loop_operation_started, 1);
  assert.equal(counts.agent_loop_operation_accepted, 1);
  for (const type of ["agent_loop_operation_terminal", "tool_result", "tool_result_message", "turn_result"]) assert.equal(counts[type] ?? 0, 0);
  const projection = replayTranscriptEntries(entries);
  const messages = projection.messages;
  new ContextStore(messages);
  let completedProjectionError;
  try {validateCompletedToolProjection(messages);} catch (error) {completedProjectionError = error.message;}
  assert.equal(completedProjectionError, undefined);
  const calls = messages.flatMap(message => message.content).filter(block => block.type === "tool_call");
  assert.equal(calls.length, 0);
  assert(projection.diagnostics.some(diagnostic => diagnostic.message === "Skipping durable message for incomplete turn tcp-deployment-run."));
  const start = entries.find(entry => entry.type === "agent_loop_operation_started");
  const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: storage.transcript, restoredEntries: entries});
  const recovery = ledger.recover(start);
  assert.deepEqual(recovery, {state: "incomplete"});
  const receivedAssistant = entries.find(entry => entry.type === "assistant_message");
  assert.equal(receivedAssistant.message.content.find(block => block.type === "tool_call").id, "host-probe-call");
  assert.throws(() => validateCompletedToolProjection([receivedAssistant.message]), /Context contains unpaired tool calls/);
  const receipt = receivedAssistant.runtimeCommit;
  assert((await storage.transcript.queryCommitEntries(receipt.operationId)).some(entry => entry.entryId === receivedAssistant.entryId));
  assert.equal((await storage.transcript.queryCommitEntries("host-probe-call")).length, 0);
  assert.equal((await storage.transcript.queryCommitEntries(start.turnId + ":result")).length, 0);
  const moduleCalls = (await readFile(resolve(caseRoot, "stdio-module-calls.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
  assert(moduleCalls.some(record => record.kind === "response" && record.response.payload?.receipt?.receiptId === receipt.receiptId));
  const batches = moduleCalls.filter(record => record.kind === "request" && record.call.payload?.operation === "execute_batch");
  assert.equal(batches.length, 1);
  assert(!moduleCalls.some(record => record.kind === "response" && record.requestId === batches[0].call.requestId));
  const attemptedResults = moduleCalls.filter(record => record.kind === "request" && record.call.payload?.operation === "persist_message"
    && record.call.payload.message.content.some(block => block.type === "tool_result"));
  assert.equal(attemptedResults.length, 2);
  assert(attemptedResults.every(record => moduleCalls.some(other => other.kind === "rejected" && other.requestId === record.call.requestId)));
  const effect = await readFile(barrier.entry.path, "utf8");
  assert.equal(effect, "D builtin write effect\n");
  assert.equal(barrier.decisions.length, 1);
  assert.equal(barrier.builtinExecutions.length, 1);
  assert.equal(barrier.capturedModelRequests.length, 1);
  const lifecycle = JSON.parse(await readFile(resolve(caseRoot, "stdio-lifecycle.json"), "utf8"));
  assert.equal(lifecycle.exitCode, 0);
  for (const pid of [supervisor.hostPid, lifecycle.pid]) assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
  const trace = await queryRuntimeTrace({root: resolve(caseRoot, "../traces/allow")}, {
    workspaceId: "D-observation-audit", sessionId: start.sessionId, turnId: start.turnId,
  });
  const report = {node: process.version, pid: process.pid, caseRoot, transcriptPath: storage.transcriptPath,
    hostPid: supervisor.hostPid, hostExit: supervisor.status, child: lifecycle, cleanupSignals: supervisor.cleanupSignals,
    counts, effect, permissionDecisions: 1, builtinEntries: 1, nativeWrites: 1, modelRequestsBeforeCrash: 1,
    operation: {operationId: start.operationId, recovery}, contextConstructor: "valid; incomplete-turn assistant omitted",
    completedProjectionError: completedProjectionError ?? null, projectedToolCalls: calls.length, projectionDiagnostics: projection.diagnostics,
    assistantReceipt: receipt, resultReceiptCount: 0, turnReceiptCount: 0,
    executeBatchRequests: 1, executeBatchResponseCount: 0,
    attemptedSyntheticResultPersistsAfterHostDeath: attemptedResults.map(record => ({requestId: record.call.requestId,
      error: record.call.payload.message.content.find(block => block.type === "tool_result").raw.error})),
    trace: {records: trace.records.length, completeness: trace.completeness, reasons: trace.reasons},
    limitation: "Process crash after observed native write, no fsync/power-loss claim; sidecar self-exit observed near existing turn deadline, not proof of immediate EOF drain"};
  await writeFile(resolve(output, "before-recovery.entries.json"), JSON.stringify(entries, null, 2) + "\n");
  await writeFile(resolve(output, "before-recovery.transcript.jsonl"), original);
  await writeFile(target, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally {await storage.dispose();}
assert.equal(await readFile(storage.transcriptPath, "utf8"), original);
