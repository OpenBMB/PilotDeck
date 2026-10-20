import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const load = path => import(pathToFileURL(resolve(root, path)));
const {JsonlTranscriptWriter} = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const reports = [];
for (const mode of ["unknown-default", "unknown-ledger-query"]) {
  const directory = resolve(here, "../artifacts/direct-builtin-" + mode);
  const target = resolve(directory, "fresh-process-query.json");
  assert(!existsSync(target));
  const result = JSON.parse(await readFile(resolve(directory, "result.json"), "utf8"));
  const original = await readFile(result.transcriptPath, "utf8");
  assert.equal(original, await readFile(resolve(directory, "before.transcript.jsonl"), "utf8"));
  const entries = original.trim().split("\n").map(JSON.parse);
  const writer = new JsonlTranscriptWriter({path: result.transcriptPath});
  try {
    const ledger = new SessionAgentLoopOperationLedger({sessionId: result.originalIdentity.sessionId, transcript: writer, restoredEntries: entries});
    const identity = result.ledgerCalls[0].args[0];
    assert.notEqual(identity.requestId, result.originalIdentity.requestId);
    assert.notDeepEqual(identity.binding, result.originalIdentity.binding);
    const state = ledger.recover(identity);
    assert.equal(state.state, "result_unknown");
    assert.equal(state.unknown.code, "SIDECAR_INSTANCE_RESTARTED");
    assert.equal(ledger.reconcile(state.unknown), undefined);
    assert.deepEqual(result.ledgerCalls.map(call => call.method), mode === "unknown-default" ? ["recover"] : ["recover", "reconcile"]);
    if (mode === "unknown-ledger-query") {
      assert.deepEqual(result.ledgerCalls[1].args[0], state.unknown);
      assert.equal(result.reconciliations[0].result, null);
    }
    const saved = entries.filter(entry => entry.type === "tool_result_message");
    assert.equal(saved.length, 1);
    assert.equal(saved[0].message.content.find(block => block.type === "tool_result").raw.type, "success");
    assert((await writer.queryCommitEntries(saved[0].runtimeCommit.operationId)).some(entry => entry.entryId === saved[0].entryId));
    const terminals = entries.filter(entry => entry.type === "agent_loop_operation_terminal");
    assert.equal(terminals.length, 1);
    assert.equal(terminals[0].outcome, "result_unknown");
    assert.equal(entries.find(entry => entry.type === "turn_result").result.type, "error");
    assert.deepEqual(result.wire.filter(row => row.direction === "send").map(row => row.method), ["hello", "capabilities"]);
    assert.equal(result.lifecycle.filter(row => row.kind === "execute").length, 0);
    assert.equal(result.modelCalls, 0);
    assert.equal(result.toolCalls, 0);
    assert.equal(result.events.length, 0);
    assert.equal(result.callerError.code, null);
    assert.match(result.callerError.message, /unknown terminal and cannot be safely re-executed/);
    assert.equal(result.status.code, 0);
    for (const pid of [result.pid, result.childPid]) assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
    assert.equal(await readFile(result.effectPath, "utf8"), "D builtin write effect\n");
    const report = {mode, node: process.version, pid: process.pid, runnerPid: result.pid, sidecarPid: result.childPid,
      actualLedgerRecovery: state.state, oldUnknownCode: state.unknown.code,
      explicitLedgerQuery: mode === "unknown-ledger-query", ledgerResolution: "undefined",
      callerError: result.callerError, executeCount: 0, modelCalls: 0, toolCalls: 0,
      transcriptUnchanged: true, oldToolResult: "success", resultReceiptId: saved[0].runtimeCommit.receiptId,
      resultReceiptQueryable: true, oldHostTurn: "error", fileEffect: "D builtin write effect\n",
      limitation: "Direct M17 operation retry after real builtin sidecar restart; no Session wrapper or completed reconciliation injected; tool receipt is not a full-loop terminal"};
    reports.push({target, report});
  } finally {await writer.close();}
  assert.equal(await readFile(result.transcriptPath, "utf8"), original);
}
for (const {target, report} of reports) {
  await writeFile(target, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
