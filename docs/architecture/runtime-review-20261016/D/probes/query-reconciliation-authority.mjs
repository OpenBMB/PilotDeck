import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const input = resolve(here, "../artifacts/sidecar-process-restart-receipts");
const output = resolve(here, "../artifacts/reconciliation-authority");
assert(!existsSync(output), "Preserve existing reconciliation evidence.");
await mkdir(output);
const load = path => import(pathToFileURL(resolve(root, path)));
const { JsonlTranscriptWriter } = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const verified = [];
for (const mode of ["unresolved", "receipt-reconciled"]) {
  const directory = resolve(input, mode);
  const path = resolve(directory, "session.jsonl");
  const before = await readFile(path, "utf8");
  const entries = before.trim().split("\n").map(JSON.parse);
  const row = JSON.parse(await readFile(resolve(directory, "result.json"), "utf8"));
  const start = entries.find(entry => entry.type === "agent_loop_operation_started");
  const writer = new JsonlTranscriptWriter({ path });
  try {
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: start.sessionId, transcript: writer, restoredEntries: entries });
    const unknown = row.reconciliations[0].unknown;
    const resultReceipt = row.capturedCommitResponse.payload.receipt;
    const toolEntries = await writer.queryCommitEntries(resultReceipt.operationId);
    const turnEntries = await writer.queryCommitEntries(start.turnId + ":result");
    const recovery = ledger.recover(start);
    const resolution = ledger.reconcile(unknown);
    assert.equal(toolEntries.filter(entry => entry.type === "tool_result_message").length, 1);
    assert.equal(turnEntries.filter(entry => entry.type === "turn_result").length, 1);
    assert.equal(await readFile(resolve(directory, "effect-counter.txt"), "utf8"), "1");
    if (mode === "unresolved") {
      assert.equal(recovery.state, "result_unknown");
      assert.equal(resolution, undefined);
      assert.equal(turnEntries[0].result.type, "error");
    } else {
      assert.equal(recovery.state, "terminal");
      assert.equal(resolution.outcome, "completed");
      assert.deepEqual(resolution, recovery.resolution);
      assert.equal(turnEntries[0].result.type, "success");
    }
    verified.push({ mode, operationId: start.operationId, toolCommitOperationId: resultReceipt.operationId,
      distinctOperationIds: start.operationId !== resultReceipt.operationId,
      toolReceiptId: resultReceipt.receiptId, toolEntryIds: toolEntries.map(entry => entry.entryId),
      turnReceiptType: turnEntries[0].result.type, recoveredState: recovery.state,
      reconcileOutcome: resolution?.outcome ?? null, effectCounter: "1",
      durableTerminalOutcomes: entries.filter(entry => entry.type === "agent_loop_operation_terminal").map(entry => entry.outcome) });
  } finally { await writer.close(); }
  assert.equal(await readFile(path, "utf8"), before, "Query must preserve original JSONL.");
}
const report = { node: process.version, pid: process.pid,
  method: "Fresh process calls actual durable ledger.reconcile on original OS-crash histories alongside tool/turn receipt queries; original JSONL unchanged",
  limit: "Completed resolution was supplied by the earlier audit reconciler; receipt availability alone does not establish full AgentLoop completion",
  verified };
await writeFile(resolve(output, "result.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
