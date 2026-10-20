import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/direct-crash-operation-retry");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const report = JSON.parse(await readFile(resolve(output, "result.json"), "utf8"));
const baseline = JSON.parse(await readFile(resolve(here, "../artifacts/host-crash-after-native-write/fresh-process-query.json"), "utf8"));
const barrier = JSON.parse(await readFile(resolve(here, "../artifacts/host-crash-after-native-write/barrier.json"), "utf8"));
const original = await readFile(baseline.transcriptPath, "utf8");
assert.equal(original, await readFile(resolve(here, "../artifacts/host-crash-original-run-retry-observed/before.transcript.jsonl"), "utf8"));
const entries = original.trim().split("\n").map(JSON.parse);
const load = path => import(pathToFileURL(resolve(root, path)));
const {JsonlTranscriptWriter} = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const writer = new JsonlTranscriptWriter({path: baseline.transcriptPath});
try {
  const ledger = new SessionAgentLoopOperationLedger({sessionId: report.originalIdentity.sessionId, transcript: writer, restoredEntries: entries});
  const [call] = report.ledgerCalls;
  assert.equal(report.ledgerCalls.length, 1);
  assert.equal(call.method, "recover");
  assert.notEqual(call.args[0].requestId, report.originalIdentity.requestId);
  assert.notDeepEqual(call.args[0].binding, report.originalIdentity.binding);
  assert.deepEqual(ledger.recover(call.args[0]), {state: "incomplete"});
  assert.deepEqual(report.callerError, {name: "Error", code: null, message: "A recovered sidecar operation is incomplete and cannot be safely re-executed."});
  assert.deepEqual(report.wire.filter(row => row.direction === "send").map(row => row.method), ["hello", "capabilities"]);
  assert.equal(report.lifecycle.filter(row => row.kind === "execute").length, 0);
  assert.equal(report.modelCalls, 0);
  assert.equal(report.toolCalls, 0);
  assert.equal(report.status.code, 0);
  for (const pid of [report.pid, report.childPid]) assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
  const effect = await readFile(barrier.entry.path, "utf8");
  assert.equal(effect, "D builtin write effect\n");
  const assistant = entries.find(entry => entry.type === "assistant_message" && entry.turnId === report.originalIdentity.turnId);
  assert((await writer.queryCommitEntries(assistant.runtimeCommit.operationId)).some(entry => entry.entryId === assistant.entryId));
  assert.equal(entries.filter(entry => entry.type === "tool_result" || entry.type === "tool_result_message").length, 0);
  assert.equal(entries.filter(entry => entry.type === "turn_result" && entry.turnId === report.originalIdentity.turnId).length, 0);
  const verified = {node: process.version, pid: process.pid, runnerPid: report.pid, sidecarPid: report.childPid,
    actualLedgerRecovery: "incomplete", requestAndBindingChanged: true, sentMethods: ["hello", "capabilities"],
    executeCount: 0, modelCalls: 0, toolCalls: 0, callerError: report.callerError,
    transcriptUnchanged: true, fileEffect: effect, assistantReceiptQueryable: true, resultEntries: 0,
    limitation: "Direct public M17 runner, no Gateway or Session terminal wrapper; actual crash ledger with fresh TCP process; does not close original eight or reconcile prior effect"};
  await writeFile(target, JSON.stringify(verified, null, 2) + "\n");
  console.log(JSON.stringify(verified, null, 2));
} finally {await writer.close();}
assert.equal(await readFile(baseline.transcriptPath, "utf8"), original);
