import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/sidecar-process-restart-receipts");
const {rows} = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const {JsonlTranscriptWriter} = await import(pathToFileURL(resolve(root, "src/session/transcript/JsonlTranscriptWriter.ts")));
const {SessionAgentLoopOperationLedger} = await import(pathToFileURL(resolve(root, "src/agent/modules/transport/sessionOperationLedger.ts")));
const {replayTranscriptEntries} = await import(pathToFileURL(resolve(root, "src/session/transcript/TranscriptReplay.ts")));
const {validateToolProjection} = await import(pathToFileURL(resolve(root, "src/agent/runtime/context/ContextStore.ts")));
const verified = [];
for (const row of rows) {
  const directory = resolve(output, row.mode);
  const path = resolve(directory, "session.jsonl");
  const entries = (await readFile(path, "utf8")).trim().split("\n").map(JSON.parse);
  const children = row.lifecycle.filter(event => event.kind === "ready");
  assert.equal(children.length, 2);
  assert.notEqual(children[0].pid, children[1].pid);
  assert.notEqual(children[0].pid, row.hostPid);
  assert.equal(children[0].address.port, children[1].address.port);
  assert(row.lifecycle.some(event => event.kind === "exit" && event.pid === children[0].pid && event.signal === "SIGKILL"));
  assert(row.lifecycle.some(event => event.kind === "exit" && event.pid === children[1].pid && event.code === 0));
  const executeSends = row.wire.filter(event => event.direction === "host-send" && event.message.method === "execute");
  assert.equal(executeSends.length, 1);
  assert.equal(row.lifecycle.filter(event => event.kind === "execute").length, 1);
  assert.equal(row.toolExecutions, 1);
  assert.equal(row.modelRequests, 1);
  assert.equal(await readFile(resolve(directory, "effect-counter.txt"), "utf8"), "1");
  assert.equal(row.reconnects.length, 1);
  assert.equal(row.reconciliations.length, 1);
  assert.equal(row.reconciliations[0].unknown.code, "SIDECAR_INSTANCE_RESTARTED");
  assert.equal(row.callerError, null);
  assert.equal(row.capabilities.runtimeCommitReceipts, 1);
  assert.equal(entries.filter(entry => entry.type === "assistant_message").length, 1);
  const result = entries.filter(entry => entry.type === "tool_result_message");
  assert.equal(result.length, 1);
  assert.equal(entries.filter(entry => entry.type === "tool_result").length, 1);
  validateToolProjection(replayTranscriptEntries(entries).messages);
  const writer = new JsonlTranscriptWriter({path});
  try {
    const receipt = row.capturedCommitResponse.payload.receipt;
    const queried = await writer.queryCommitEntries(receipt.operationId);
    assert(queried.some(entry => entry.entryId === result[0].entryId));
    assert.equal(result[0].runtimeCommit.receiptId, receipt.receiptId);
    const start = entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: writer, restoredEntries: entries});
    const recovered = ledger.recover(start);
    assert.equal(recovered.state, row.mode === "unresolved" ? "result_unknown" : "terminal");
    const turn = entries.find(entry => entry.type === "turn_result");
    assert.equal(turn.result.type, row.mode === "unresolved" ? "error" : "success");
    assert((await writer.queryCommitEntries(start.turnId + ":result")).some(entry => entry.entryId === turn.entryId));
    verified.push({mode: row.mode, childPids: children.map(child => child.pid), executeSends: executeSends.length, replacementExecuteCount: 0, toolExecutions: row.toolExecutions,
      effectCounter: "1", recoveredState: recovered.state, turnType: turn.result.type, resultEntryId: result[0].entryId, receiptId: receipt.receiptId,
      rawFactRuntimeCommits: entries.filter(entry => entry.type === "tool_call" || entry.type === "tool_result").map(entry => entry.runtimeCommit ?? null), replayValidation: "no error"});
  } finally { await writer.close(); }
}
await writeFile(resolve(output, "fresh-process-query.json"), JSON.stringify({node: process.version, pid: process.pid, method: "Fresh process reopens actual JSONL, reconstructs production operation ledger, validates replay and queries exact message/turn receipts; no state mutation", verified}, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
