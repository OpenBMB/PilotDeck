import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/preaccept-effect-boundary");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const { rows } = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const { JsonlTranscriptWriter } = await import(pathToFileURL(resolve(root, "src/session/transcript/JsonlTranscriptWriter.ts")));
const { SessionAgentLoopOperationLedger } = await import(pathToFileURL(resolve(root, "src/agent/modules/transport/sessionOperationLedger.ts")));
const verified = [];
for (const row of rows) {
  const directory = resolve(output, row.mode);
  const path = resolve(directory, "session.jsonl");
  const before = await readFile(path, "utf8");
  const entries = before.trim().split("\n").map(JSON.parse);
  const start = entries.find(entry => entry.type === "agent_loop_operation_started");
  const turn = entries.find(entry => entry.type === "turn_result");
  const actualEffect = await readFile(resolve(directory, "effect-counter.txt"), "utf8").catch(() => "0");
  assert.equal(actualEffect, row.mode === "before-send" ? "0" : "1");
  assert.equal(row.wire.filter(record => record.kind === "send-attempt" && record.method === "execute").length, 1);
  assert.equal(row.wire.filter(record => record.kind === "sent" && record.method === "execute").length, row.mode === "before-send" ? 0 : 1);
  assert.equal(row.lifecycle.filter(record => record.kind === "effect").length, Number(actualEffect));
  assert(row.lifecycle.some(record => record.kind === "exit" && record.pid === row.childPid && record.code === 0));
  assert.notEqual(row.childPid, row.hostPid);
  assert.equal(entries.filter(entry => entry.type === "agent_loop_operation_accepted").length, 0);
  assert.equal(entries.filter(entry => entry.type === "agent_loop_operation_terminal").length, 0);
  const writer = new JsonlTranscriptWriter({ path });
  try {
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: start.sessionId, transcript: writer, restoredEntries: entries });
    const recovered = ledger.recover(start);
    assert.equal(recovered.state, "incomplete");
    const retryIdentity = { ...start, requestId: "different-attempt", binding: { moduleInstanceId: "replacement", connectionGeneration: "replacement-generation" } };
    assert.equal(ledger.recover(retryIdentity).state, "incomplete");
    const receipts = await writer.queryCommitEntries(start.turnId + ":result");
    assert.equal(receipts.length, 1);
    assert.equal(receipts[0].entryId, turn.entryId);
    assert.equal(turn.result.type, "error");
    assert.equal((await writer.queryCommitEntries(start.operationId)).length, 0);
    verified.push({ mode: row.mode, childPid: row.childPid, actualEffect, executeAttempts: 1,
      sentExecute: row.mode === "before-send" ? 0 : 1, acceptedEntries: 0, operationTerminals: 0,
      recoveredState: recovered.state, retryWithNewBindingState: ledger.recover(retryIdentity).state,
      hostTurnType: turn.result.type, hostTurnReceiptId: turn.runtimeCommit.receiptId,
      hostTurnErrors: turn.result.errors, callerError: row.callerError, originalTextUnchanged: true });
  } finally { await writer.close(); }
  assert.equal(await readFile(path, "utf8"), before);
}
await writeFile(target, JSON.stringify({ node: process.version, pid: process.pid,
  method: "Fresh process queries actual sidecar-effect files and unmodified JSONL using production ledger recover, changed-attempt recovery identity, and Host turn receipt query; no execute or ledger mutation", verified }, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
