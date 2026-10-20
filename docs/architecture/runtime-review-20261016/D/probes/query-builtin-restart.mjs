import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/builtin-write-process-restart");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const row = JSON.parse(await readFile(resolve(output, "allow/result.json"), "utf8"));
const state = row.processRestart;
const load = path => import(pathToFileURL(resolve(root, path)));
const { JsonlTranscriptWriter } = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
const { validateToolProjection } = await load("src/agent/runtime/context/ContextStore.ts");
const { queryRuntimeTrace } = await load("src/agent/runtime/observation/TraceStore.ts");
const before = await readFile(row.transcriptPath, "utf8");
const entries = before.trim().split("\n").map(JSON.parse);
const children = state.lifecycle.filter(event => event.kind === "ready");
assert.equal(children.length, 2);
assert.notEqual(children[0].pid, children[1].pid);
assert.equal(children[0].address.port, children[1].address.port);
for (const child of children) {
  assert.notEqual(child.pid, row.hostPid);
  assert.throws(() => process.kill(child.pid, 0), error => error.code === "ESRCH");
}
assert(state.lifecycle.some(event => event.kind === "exit" && event.pid === children[0].pid && event.signal === "SIGKILL"));
assert(state.lifecycle.some(event => event.kind === "exit" && event.pid === children[1].pid && event.code === 0));
assert.equal(state.lifecycle.filter(event => event.kind === "execute").length, 1);
assert.equal(state.wire.filter(event => event.direction === "host-send" && event.message.method === "execute").length, 1);
assert.equal(state.wire.filter(event => event.direction === "host-receive" && event.message.module === "capability" && event.message.payload.operation === "execute_batch").length, 1);
assert.equal(state.reconnects.length, 1);
assert.equal(state.reconciliations.length, 1);
assert.equal(state.reconciliations[0].code, "SIDECAR_INSTANCE_RESTARTED");
assert.equal(row.permissionDecisions.length, 1);
assert.equal(row.permissionEntries.filter(entry => entry.type === "permission_completed").length, 1);
assert.equal(row.toolExecutions, 1);
assert.equal(row.builtinExecutions.length, 1);
assert.equal(row.builtinExecutions[0].result.metadata.bytesWritten, 23);
assert(row.builtinRegistrations.some(record => record.stack.includes("createBuiltinRegistry") && record.stack.includes("ProjectExecutionWorldBundle")));
assert.equal(await readFile(resolve(row.root, "builtin-effect.txt"), "utf8"), "D builtin write effect\n");
assert.equal(row.capturedModelRequests.length, 1);
const facts = entries.filter(entry => entry.type === "tool_result");
const results = entries.filter(entry => entry.type === "tool_result_message");
assert.equal(facts.length, 1);
assert.equal(results.length, 1);
assert.equal(facts[0].result.toolName, "write_file");
assert.equal(facts[0].result.type, "success");
assert.deepEqual(facts[0].result, results[0].message.content.find(block => block.type === "tool_result").raw);
assert(facts[0].sequence < results[0].sequence);
assert.equal(entries.filter(entry => entry.type === "assistant_message").length, 1);
validateToolProjection(replayTranscriptEntries(entries).messages);
const receipt = state.capturedResponse.payload.receipt;
assert.equal(results[0].runtimeCommit.receiptId, receipt.receiptId);
const trace = await queryRuntimeTrace({root: resolve(output, "traces/allow")}, {
  workspaceId: "D-observation-audit", sessionId: "tcp-deployment-session", turnId: "tcp-deployment-run",
});
const commits = trace.records.filter(record => record.name === "operation.committed" && record.data.receipt?.receiptId === receipt.receiptId);
const links = trace.records.filter(record => record.name === "context.commit-linked" && record.data.receipt?.receiptId === receipt.receiptId);
const mutations = trace.records.filter(record => record.name === "operation.applied" && record.data.receipt?.commitReceiptId === receipt.receiptId);
assert.equal(commits.length, 1);
assert.equal(links.length, 0);
assert.equal(mutations.length, 0);
const writer = new JsonlTranscriptWriter({path: row.transcriptPath});
let verified;
try {
  assert((await writer.queryCommitEntries(receipt.operationId)).some(entry => entry.entryId === results[0].entryId));
  assert.equal((await writer.queryCommitEntries("host-probe-call")).length, 0);
  const start = entries.find(entry => entry.type === "agent_loop_operation_started");
  const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: writer, restoredEntries: entries});
  const recovered = ledger.recover(start);
  assert.equal(recovered.state, "result_unknown");
  assert.equal(await ledger.reconcile(state.reconciliations[0]), undefined);
  const turn = entries.find(entry => entry.type === "turn_result");
  assert.equal(turn.result.type, "error");
  assert((await writer.queryCommitEntries(start.turnId + ":result")).some(entry => entry.entryId === turn.entryId));
  verified = {node: process.version, pid: process.pid, hostPid: row.hostPid, childPids: children.map(child => child.pid),
    executeSends: 1, replacementExecuteCount: 0, executeBatchCount: 1, permissionDecisions: 1,
    builtinExecutions: 1, fileContent: "D builtin write effect\n", modelRequests: 1,
    resultEntryId: results[0].entryId, receiptId: receipt.receiptId, commitOperationId: receipt.operationId,
    operationCommitted: commits.length, contextLinks: links.length, M16Applies: mutations.length,
    replay: "valid", ledgerState: recovered.state, ledgerReconcile: "undefined", hostTurn: turn.result.type,
    rawFactRuntimeCommits: entries.filter(entry => entry.type === "tool_call" || entry.type === "tool_result").map(entry => entry.runtimeCommit ?? null),
    trace: {records: trace.records.length, completeness: trace.completeness, reasons: trace.reasons}};
} finally { await writer.close(); }
assert.equal(await readFile(row.transcriptPath, "utf8"), before);
await writeFile(target, JSON.stringify(verified, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
