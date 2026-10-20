import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/stdio-history-recovery-configured");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const load = path => import(pathToFileURL(resolve(root, path)));
const { JsonlTranscriptWriter } = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const { ContextStore } = await load("src/agent/runtime/context/ContextStore.ts");
const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
const verified = [];
for (const mode of ["allow", "ask-abort"]) {
  const directory = resolve(output, mode);
  const result = JSON.parse(await readFile(resolve(directory, "result.json"), "utf8"));
  const originalText = await readFile(result.originalPath, "utf8");
  const original = originalText.trim().split("\n").map(JSON.parse);
  const after = JSON.parse(await readFile(resolve(directory, "after.entries.json"), "utf8"));
  assert.deepEqual(after.slice(0, original.length), original);
  const runId = "stdio-history-recovery-turn";
  const start = after.find(entry => entry.type === "agent_loop_operation_started" && entry.turnId === runId);
  assert(start);
  const originalMessages = original.filter(entry => entry.type === "tool_result_message");
  const finalMessages = after.filter(entry => entry.type === "tool_result_message");
  assert.deepEqual(finalMessages, originalMessages);
  const { createAgentProjectSessionStorage } = await load("src/session/storage/ProjectSessionStorage.ts");
  const storage = createAgentProjectSessionStorage({ projectRoot: directory, pilotHome: directory, sessionId: start.sessionId });
  const before = await readFile(storage.transcriptPath, "utf8");
  assert.deepEqual(before.trim().split("\n").map(JSON.parse), after);
  await storage.dispose();
  const writer = new JsonlTranscriptWriter({ path: storage.transcriptPath });
  try {
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: start.sessionId, transcript: writer, restoredEntries: after });
    const recovery = ledger.recover(start);
    const turn = after.find(entry => entry.type === "turn_result" && entry.turnId === runId);
    assert(turn);
    const turnQueries = await writer.queryCommitEntries(runId + ":result");
    assert(turnQueries.some(entry => entry.entryId === turn.entryId));
    for (const entry of originalMessages) assert((await writer.queryCommitEntries(entry.runtimeCommit.operationId)).some(found => found.entryId === entry.entryId));
    let contextError = null;
    try { new ContextStore(replayTranscriptEntries(after).messages); }
    catch (error) { contextError = error.message; }
    if (mode === "allow") {
      assert.equal(recovery.state, "terminal");
      assert.equal(recovery.resolution.outcome, "completed");
      assert.equal(turn.result.type, "success");
      assert.equal(result.modelRequests, 1);
      assert.equal(contextError, null);
    } else {
      assert.equal(recovery.state, "result_unknown");
      assert.equal(recovery.unknown.code, "TRANSPORT_INTERRUPTED");
      assert.equal(ledger.reconcile(recovery.unknown), undefined);
      assert.equal(turn.result.type, "error");
      assert.equal(result.modelRequests, 0);
      assert.match(contextError, /Unpaired tool result: host-probe-call/);
    }
    assert.equal(result.toolExecutions, 0);
    assert.equal(result.executeCount, 1);
    assert.equal(result.child.exitCode, 0);
    verified.push({ mode, gatewayPid: result.pid, sidecarPid: result.child.pid, originalPrefixUnchanged: true,
      originalToolResultEntryIds: originalMessages.map(entry => entry.entryId), exactOriginalReceiptsFound: originalMessages.length,
      executeCount: result.executeCount, modelRequests: result.modelRequests, toolExecutions: result.toolExecutions,
      recoveredState: recovery.state, outcome: recovery.resolution?.outcome ?? null,
      unknownCode: recovery.unknown?.code ?? null, turnType: turn.result.type,
      turnReceiptId: turn.runtimeCommit.receiptId, contextError, originalEffect: result.originalEffect });
  } finally { await writer.close(); }
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  assert.equal(await readFile(result.originalPath, "utf8"), originalText);
}
await writeFile(target, JSON.stringify({ node: process.version, pid: process.pid,
  method: "Fresh read process verifies unmodified original/copy prefix, exact original receipts, new turn receipt, production ledger and ContextStore for independent Gateway/stdio recovery control and failure", verified }, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
