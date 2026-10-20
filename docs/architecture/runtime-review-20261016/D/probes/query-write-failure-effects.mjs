import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const load = path => import(pathToFileURL(resolve(root, path)));
const { JsonlTranscriptWriter } = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
const { ContextStore } = await load("src/agent/runtime/context/ContextStore.ts");
const { queryRuntimeTrace } = await load("src/agent/runtime/observation/TraceStore.ts");
const reports = [];
const comparisons = [];
for (const [run, fault] of [["session-write-failure-before", "before-write"], ["session-write-failure-after", "after-write"]]) {
  const output = resolve(here, "../artifacts", run);
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const {rows: [row]} = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
  assert.equal(row.sessionProvider.writeFault, fault);
  const [write] = row.sessionProvider.writes;
  assert.equal(row.sessionProvider.writes.length, 1);
  const effect = await readFile(write.path, "utf8").catch(() => null);
  assert.equal(effect, fault === "after-write" ? "D builtin write effect\n" : null);
  if (fault === "after-write") {
    assert.equal(write.readbackBeforeFailure, effect);
    assert.equal(write.result.action, "created");
  } else assert.equal(write.result, undefined);
  assert.equal(row.toolExecutions, 1);
  assert.equal(row.permissionDecisions.length, 1);
  assert.equal(row.permissionDecisions[0].decision.type, "allow");
  const before = await readFile(row.transcriptPath, "utf8");
  const entries = before.trim().split("\n").map(JSON.parse);
  const facts = entries.filter(entry => entry.type === "tool_result");
  const messages = entries.filter(entry => entry.type === "tool_result_message");
  assert.equal(facts.length, 1);
  assert.equal(messages.length, 1);
  const result = facts[0].result;
  assert.equal(result.type, "error");
  assert.equal(result.error.code, "tool_execution_failed");
  assert.equal(result.error.message, "D injected filesystem completion unavailable");
  assert.equal(result.data, undefined);
  assert.equal(result.metadata?.executionOutcome, undefined);
  const saved = messages[0].message.content.find(block => block.type === "tool_result");
  assert.deepEqual(saved.raw, result);
  assert.equal(row.capturedModelRequests.length, 2);
  const visible = row.capturedModelRequests[1].messages.flatMap(message => message.content).filter(block => block.type === "tool_result");
  assert.equal(visible.length, 1);
  assert.deepEqual(visible[0].raw, result);
  comparisons.push({error: result.error, content: result.content, metadata: result.metadata});
  new ContextStore(replayTranscriptEntries(entries).messages);
  const writer = new JsonlTranscriptWriter({path: row.transcriptPath});
  try {
    const receipt = messages[0].runtimeCommit;
    assert((await writer.queryCommitEntries(receipt.operationId)).some(entry => entry.entryId === messages[0].entryId));
    assert.equal((await writer.queryCommitEntries("host-probe-call")).length, 0);
    assert(row.childModuleCalls.some(record => record.kind === "response" && record.response.payload?.receipt?.receiptId === receipt.receiptId));
    const trace = await queryRuntimeTrace({root: resolve(output, "traces/allow")}, {
      workspaceId: "D-observation-audit", sessionId: "tcp-deployment-session", turnId: "tcp-deployment-run",
    });
    const mutations = trace.records.filter(record => record.name === "operation.applied" && record.data.receipt?.commitReceiptId === receipt.receiptId);
    assert.equal(mutations.length, 1);
    assert.equal(mutations[0].data.attribution.actor, "M16.tool-projection");
    const start = entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: writer, restoredEntries: entries});
    assert.equal(ledger.recover(start).resolution.outcome, "completed");
    assert.equal(entries.find(entry => entry.type === "turn_result").result.type, "success");
    assert.equal(row.childLifecycle.exitCode, 0);
    assert.throws(() => process.kill(row.childLifecycle.pid, 0), error => error.code === "ESRCH");
    assert.equal(row.sessionProvider.lifecycle.filter(event => event.kind === "handle-dispose").length, 1);
    assert.equal(row.sessionProvider.lifecycle.filter(event => event.kind === "provider-dispose").length, 1);
    const verified = {node: process.version, pid: process.pid, hostPid: row.hostPid, childPid: row.childLifecycle.pid,
      fault, permissionDecisions: 1, builtinEntries: 1, fsAttempts: 1, actualEffect: effect,
      error: result.error, modelResultMatchesFactAndMessage: true, modelRequests: 2,
      resultEntryId: messages[0].entryId, receiptId: receipt.receiptId, M16Applies: 1,
      rawFactRuntimeCommit: facts[0].runtimeCommit ?? null, toolIdReceiptQueryCount: 0,
      ledgerOutcome: "completed", hostTurn: "success", replay: "valid",
      trace: {completeness: trace.completeness, reasons: trace.reasons},
      limitation: "Injected audit fs completion loss; native write executes only in after-write case; no retry or production storage outage claim"};
    reports.push({target, verified});
  } finally {await writer.close();}
  assert.equal(await readFile(row.transcriptPath, "utf8"), before);
}
assert.deepEqual(comparisons[0], comparisons[1]);
for (const {target, verified} of reports) {
  verified.beforeAfterErrorContentAndRecoveryEqual = true;
  await writeFile(target, JSON.stringify(verified, null, 2) + "\n");
  console.log(JSON.stringify(verified, null, 2));
}
