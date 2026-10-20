import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/builtin-unknown-history-new-turn");
const directory = resolve(output, "allow");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const result = JSON.parse(await readFile(resolve(directory, "result.json"), "utf8"));
const originalText = await readFile(result.originalPath, "utf8");
const original = originalText.trim().split("\n").map(JSON.parse);
const load = path => import(pathToFileURL(resolve(root, path)));
const { createAgentProjectSessionStorage } = await load("src/session/storage/ProjectSessionStorage.ts");
const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
const { ContextStore } = await load("src/agent/runtime/context/ContextStore.ts");
const storage = createAgentProjectSessionStorage({projectRoot: directory, pilotHome: directory, sessionId: "tcp-deployment-session"});
const before = await readFile(storage.transcriptPath, "utf8");
let verified;
try {
  const {entries} = await storage.restore();
  assert.deepEqual(entries, JSON.parse(await readFile(resolve(directory, "after.entries.json"), "utf8")));
  assert.deepEqual(entries.slice(0, original.length), original);
  const oldResults = original.filter(entry => entry.type === "tool_result_message");
  assert.equal(oldResults.length, 1);
  assert.deepEqual(entries.filter(entry => entry.type === "tool_result_message"), oldResults);
  const ledger = new SessionAgentLoopOperationLedger({sessionId: "tcp-deployment-session", transcript: storage.transcript, restoredEntries: entries});
  const oldStart = original.find(entry => entry.type === "agent_loop_operation_started");
  const newStart = entries.find(entry => entry.type === "agent_loop_operation_started" && entry.turnId === "stdio-history-recovery-turn");
  const oldState = ledger.recover(oldStart);
  const newState = ledger.recover(newStart);
  assert.equal(oldState.state, "result_unknown");
  assert.equal(oldState.unknown.code, "SIDECAR_INSTANCE_RESTARTED");
  assert.equal(await ledger.reconcile(oldState.unknown), undefined);
  assert.equal(newState.state, "terminal");
  assert.equal(newState.resolution.outcome, "completed");
  const newTurn = entries.find(entry => entry.type === "turn_result" && entry.turnId === newStart.turnId);
  assert.equal(newTurn.result.type, "success");
  assert((await storage.transcript.queryCommitEntries(newStart.turnId + ":result")).some(entry => entry.entryId === newTurn.entryId));
  assert((await storage.transcript.queryCommitEntries(oldResults[0].runtimeCommit.operationId)).some(entry => entry.entryId === oldResults[0].entryId));
  assert.equal((await storage.transcript.queryCommitEntries("host-probe-call")).length, 0);
  assert.equal(result.modelRequests, 1);
  assert.equal(result.capturedModelRequests.length, 1);
  const modelResults = result.capturedModelRequests[0].messages.flatMap(message => message.content).filter(block => block.type === "tool_result");
  assert.equal(modelResults.length, 1);
  const saved = oldResults[0].message.content.find(block => block.type === "tool_result");
  assert.deepEqual(modelResults[0].raw, saved.raw);
  assert.equal(modelResults[0].raw.toolName, "write_file");
  assert.equal(result.toolRuntimeCalls.length, 0);
  assert.equal(result.executeCount, 1);
  const calls = (await readFile(resolve(directory, "stdio-module-calls.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
  assert.equal(calls.filter(call => call.kind === "request" && call.call.module === "capability" && call.call.payload.operation === "execute_batch").length, 0);
  assert.equal(await readFile(saved.raw.data.filePath, "utf8"), "D builtin write effect\n");
  assert(!existsSync(resolve(directory, "builtin-effect.txt")));
  new ContextStore(replayTranscriptEntries(entries).messages);
  assert.equal(result.child.exitCode, 0);
  for (const pid of [result.pid, result.child.pid]) assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
  verified = {node: process.version, pid: process.pid, gatewayPid: result.pid, sidecarPid: result.child.pid,
    sourceHistoryUnchanged: true, copiedPrefixUnchanged: true, oldOperation: oldStart.operationId,
    oldState: oldState.state, oldReconcile: "undefined", newOperation: newStart.operationId,
    newState: newState.state, newOutcome: newState.resolution.outcome, newTurn: newTurn.result.type,
    modelRequests: 1, oldToolResultVisibleToNewModel: true, toolRuntimeCalls: 0, executeBatchCalls: 0,
    oldResultEntryId: oldResults[0].entryId, oldReceiptId: oldResults[0].runtimeCommit.receiptId,
    newTurnReceiptId: newTurn.runtimeCommit.receiptId, originalEffect: "D builtin write effect\n",
    copiedWorkspaceEffect: "absent", replay: "valid", method: "Fresh production storage/ledger/ContextStore query; exact old receipt and actual captured model result; relocated history copy, no original-operation retry"};
} finally { await storage.dispose(); }
assert.equal(await readFile(result.originalPath, "utf8"), originalText);
assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
await writeFile(target, JSON.stringify(verified, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
