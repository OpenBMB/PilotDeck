import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const run = process.env.D_STDIO_QUERY_RUN ?? "stdio-permission-five-modes";
assert(/^[a-z0-9-]+$/.test(run));
const output = resolve(here, "../artifacts", run);
const queryName = process.env.D_STDIO_QUERY_NAME ?? "fresh-process-query";
assert(/^[a-z0-9-]+$/.test(queryName));
const target = resolve(output, queryName + ".json");
assert(!existsSync(target));
const load = path => import(pathToFileURL(resolve(root, path)));
const { JsonlTranscriptWriter } = await load("src/session/transcript/JsonlTranscriptWriter.ts");
const { SessionAgentLoopOperationLedger } = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
const { validateToolProjection } = await load("src/agent/runtime/context/ContextStore.ts");
const { queryRuntimeTrace } = await load("src/agent/runtime/observation/TraceStore.ts");
const { rows, builtinWrite } = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const verified = [];
for (const row of rows) {
  const before = await readFile(row.transcriptPath, "utf8");
  const entries = before.trim().split("\n").map(JSON.parse);
  const aborted = row.mode === "ask abort";
  const expectedEffects = ["allow", "ask allow"].includes(row.mode) ? "1" : "0";
  const workspace = row.sessionProvider?.bindings[0].storage.workspace ?? row.root;
  if (row.sessionProvider) {
    const state = row.sessionProvider;
    assert.equal(state.sandboxMode, "workspace-write");
    assert.equal(state.bindings.length, 1);
    assert.equal(state.writes.length, Number(expectedEffects));
    assert(!existsSync(resolve(row.root, "builtin-effect.txt")));
    for (const write of state.writes) {
      assert.equal(write.path, resolve(workspace, "builtin-effect.txt"));
      assert.equal(write.options.workspaceRoot, workspace);
      assert.equal(write.result.action, "created");
    }
    assert.equal(state.lifecycle.filter(event => event.kind === "handle-dispose").length, 1);
    assert.equal(state.lifecycle.filter(event => event.kind === "provider-dispose").length, 1);
    assert(state.lifecycle.findIndex(event => event.kind === "handle-dispose") < state.lifecycle.findIndex(event => event.kind === "provider-dispose"));
  }
  if (builtinWrite) {
    const effect = await readFile(resolve(workspace, "builtin-effect.txt"), "utf8").catch(() => null);
    assert.equal(effect, expectedEffects === "1" ? "D builtin write effect\n" : null);
    assert.equal(row.builtinEffect, effect);
    assert.equal(row.builtinExecutions.length, Number(expectedEffects));
    assert(row.builtinRegistrations.some(record => record.stack.includes("createBuiltinRegistry") && record.stack.includes("ProjectExecutionWorldBundle")));
    for (const execution of row.builtinExecutions) {
      assert.equal(execution.pid, row.hostPid);
      assert.equal(execution.result.data.filePath, resolve(workspace, "builtin-effect.txt"));
      assert.equal(execution.result.metadata.bytesWritten, 23);
    }
  } else assert.equal(await readFile(resolve(row.root, "effect-counter.txt"), "utf8").catch(() => "0"), expectedEffects);
  assert.equal(row.toolExecutions, Number(expectedEffects));
  assert.equal(row.permissionDecisions.length, 1);
  assert.equal(entries.filter(entry => entry.type === "permission_started").length, 1);
  const decisions = entries.filter(entry => entry.type === "permission_completed");
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].decision, expectedEffects === "1" ? "allow" : "deny");
  assert.equal(row.events.filter(event => event.type === "permission_request").length, row.mode.startsWith("ask") ? 1 : 0);
  assert.equal(row.events.filter(event => event.type === "turn_completed").length, 1);
  if (["ask abort", "ask timeout"].includes(row.mode)) assert.equal(row.lateAnswer.delivered, false);
  assert.notEqual(row.hostPid, row.childLifecycle.pid);
  assert.equal(row.childLifecycle.ppid, row.hostPid);
  assert.equal(row.childLifecycle.exitCode, 0);
  assert.throws(() => process.kill(row.childLifecycle.pid, 0), error => error.code === "ESRCH");
  assert.equal(row.childModuleCalls.filter(record => record.kind === "execute").length, 1);
  const requests = row.childModuleCalls.filter(record => record.kind === "request");
  assert.equal(requests.filter(record => record.call.module === "capability" && record.call.payload.operation === "execute_batch").length, 1);
  const results = entries.filter(entry => entry.type === "tool_result_message");
  assert.equal(results.length, aborted ? 2 : 1);
  let replayError = null;
  try { validateToolProjection(replayTranscriptEntries(entries).messages); }
  catch (error) { replayError = error.message; }
  if (aborted) assert.match(replayError, /Unpaired tool result/);
  else assert.equal(replayError, null);
  const writer = new JsonlTranscriptWriter({ path: row.transcriptPath });
  try {
    const receipts = [];
    const trace = builtinWrite ? await queryRuntimeTrace({root: resolve(output, "traces", row.mode)}, {
      workspaceId: "D-observation-audit", sessionId: "tcp-deployment-session", turnId: "tcp-deployment-run",
    }) : null;
    for (const entry of results) {
      const matching = await writer.queryCommitEntries(entry.runtimeCommit.operationId);
      assert(matching.some(found => found.entryId === entry.entryId));
      const response = row.childModuleCalls.find(record => record.kind === "response"
        && record.response.payload?.receipt?.receiptId === entry.runtimeCommit.receiptId);
      if (!aborted) assert(response, "Non-abort sidecar must receive actual result receipt.");
      const links = trace?.records.filter(record => record.name === "context.commit-linked" && record.data.receipt?.receiptId === entry.runtimeCommit.receiptId) ?? [];
      const mutations = trace?.records.filter(record => record.name === "operation.applied" && record.data.receipt?.commitReceiptId === entry.runtimeCommit.receiptId) ?? [];
      let visibleResults;
      if (builtinWrite && !aborted) {
        assert.equal(links.length, 1);
        assert.equal(mutations.length, 1);
        assert.equal(mutations[0].data.attribution.actor, "M16.tool-projection");
        assert.equal(row.capturedModelRequests.length, 2);
        visibleResults = row.capturedModelRequests[1].messages.flatMap(message => message.content).filter(block => block.type === "tool_result" && block.toolCallId === "host-probe-call");
        assert.equal(visibleResults.length, 1);
        const savedBlock = entry.message.content.find(block => block.type === "tool_result");
        assert.deepEqual(visibleResults[0].raw, savedBlock.raw);
        const facts = entries.filter(fact => fact.type === "tool_result" && fact.result.toolCallId === "host-probe-call");
        assert.equal(facts.length, 1);
        assert.deepEqual(facts[0].result, savedBlock.raw);
        assert(facts[0].sequence < entry.sequence);
        assert(entries.filter(fact => fact.type === "model_request").at(-1).sequence > entry.sequence);
        assert.equal(visibleResults[0].raw.toolName, "write_file");
        assert.equal(visibleResults[0].raw.type, expectedEffects === "1" ? "success" : "error");
      }
      if (builtinWrite && aborted) assert.equal(row.capturedModelRequests.length, 1);
      receipts.push({ entryId: entry.entryId, sequence: entry.sequence, receiptId: entry.runtimeCommit.receiptId,
        operationId: entry.runtimeCommit.operationId, responseReceivedBySidecar: Boolean(response),
        contextCommitLinks: links.length, M16Mutations: mutations.length,
        nextModelVisibleRawResult: visibleResults?.map(block => block.raw) });
    }
    assert.equal((await writer.queryCommitEntries("host-probe-call")).length, 0);
    const start = entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: start.sessionId, transcript: writer, restoredEntries: entries });
    const recovered = ledger.recover(start);
    const turn = entries.find(entry => entry.type === "turn_result");
    assert.equal(recovered.state, "terminal");
    assert.equal(turn.result.type, aborted ? "aborted" : "success");
    assert((await writer.queryCommitEntries(start.turnId + ":result")).some(entry => entry.entryId === turn.entryId));
    verified.push({ mode: row.mode, hostPid: row.hostPid, childPid: row.childLifecycle.pid, exitCode: 0,
      executeCount: 1, executeBatchCount: 1, permissionDecideCount: 1, finalDecision: decisions[0].decision,
      effects: expectedEffects, resultReceipts: receipts, replayError, turnType: turn.result.type,
      sessionWorld: row.sessionProvider ? {workspace, fsWrites: row.sessionProvider.writes.length, projectTargetAbsent: true,
        handleDisposals: 1, providerDisposals: 1} : undefined,
      recoveredOutcome: recovered.resolution.outcome,
      trace: trace ? {records: trace.records.length, completeness: trace.completeness, reasons: trace.reasons,
        explicitToolCorrelations: trace.records.filter(record => record.correlation.operationId === "host-probe-call" || record.correlation.logicalCallId === "host-probe-call").length} : undefined,
      rawFactRuntimeCommits: entries.filter(entry => entry.type === "tool_call" || entry.type === "tool_result").map(entry => entry.runtimeCommit ?? null) });
  } finally { await writer.close(); }
  assert.equal(await readFile(row.transcriptPath, "utf8"), before);
}
await writeFile(target, JSON.stringify({ node: process.version, pid: process.pid, method: "Separate-process actual stdio history/permission/effect/receipt/ledger/replay query; original JSONLs preserved", verified }, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
