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
for (const [run, sandboxMode] of [["session-world-write-allow", "workspace-write"], ["session-world-readonly-allow", "read-only"]]) {
  const output = resolve(here, "../artifacts", run);
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const {rows: [row]} = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
  const state = row.sessionProvider;
  assert.equal(state.sandboxMode, sandboxMode);
  assert.equal(state.bindings.length, 1);
  const binding = state.bindings[0];
  assert.equal(binding.generation, 1);
  assert.equal(binding.sessionKey, "tcp-deployment-session");
  assert.equal(state.writes.length, 1);
  const path = resolve(binding.storage.workspace, "builtin-effect.txt");
  assert.equal(state.writes[0].path, path);
  assert.equal(state.writes[0].options.workspaceRoot, binding.storage.workspace);
  assert.equal(state.lifecycle.filter(event => event.kind === "create").length, 1);
  assert.equal(state.lifecycle.filter(event => event.kind === "handle-dispose").length, 1);
  assert.equal(state.lifecycle.filter(event => event.kind === "provider-dispose").length, 1);
  assert(state.lifecycle.findIndex(event => event.kind === "handle-dispose") < state.lifecycle.findIndex(event => event.kind === "provider-dispose"));
  assert.equal(row.permissionDecisions.length, 1);
  assert.equal(row.permissionDecisions[0].decision.type, "allow");
  assert.equal(row.permissionEntries.filter(entry => entry.type === "permission_completed" && entry.decision === "allow").length, 1);
  assert.equal(row.toolExecutions, 1);
  assert.equal(row.builtinExecutions.length, 1);
  assert(!existsSync(resolve(row.root, "builtin-effect.txt")));
  const before = await readFile(row.transcriptPath, "utf8");
  const entries = before.trim().split("\n").map(JSON.parse);
  const facts = entries.filter(entry => entry.type === "tool_result");
  const messages = entries.filter(entry => entry.type === "tool_result_message");
  assert.equal(facts.length, 1);
  assert.equal(messages.length, 1);
  const saved = messages[0].message.content.find(block => block.type === "tool_result");
  assert.deepEqual(saved.raw, facts[0].result);
  assert.equal(row.capturedModelRequests.length, 2);
  const visible = row.capturedModelRequests[1].messages.flatMap(message => message.content).filter(block => block.type === "tool_result");
  assert.equal(visible.length, 1);
  assert.deepEqual(visible[0].raw, saved.raw);
  if (sandboxMode === "workspace-write") {
    assert.equal(await readFile(path, "utf8"), "D builtin write effect\n");
    assert.equal(state.writes[0].result.action, "created");
    assert.equal(saved.raw.type, "success");
    assert.equal(saved.raw.data.filePath, path);
  } else {
    assert(!existsSync(path));
    assert.equal(state.writes[0].error.code, "permission_denied");
    assert.equal(saved.raw.type, "error");
    assert.equal(saved.raw.error.code, "permission_denied");
    assert.match(saved.raw.error.message, /read-only sandbox policy/);
  }
  const lifecycle = row.executionEntities;
  assert.equal(lifecycle.durability, "memory");
  assert.equal(lifecycle.completeness, "process_local");
  assert.equal(lifecycle.records.length, 2);
  assert.deepEqual(lifecycle.records.map(record => [record.operation, record.phase]), [["create", "started"], ["create", "confirmed"]]);
  assert.equal(lifecycle.records[0].operationId, lifecycle.records[1].operationId);
  assert(lifecycle.records.every(record => record.sessionKey === binding.sessionKey && record.generation === binding.generation && record.providerId === "D-audit-native-session-world"));
  assert.notEqual(lifecycle.records[0].operationId, messages[0].runtimeCommit.operationId);
  new ContextStore(replayTranscriptEntries(entries).messages);
  const writer = new JsonlTranscriptWriter({path: row.transcriptPath});
  try {
    const receipt = messages[0].runtimeCommit;
    assert((await writer.queryCommitEntries(receipt.operationId)).some(entry => entry.entryId === messages[0].entryId));
    assert(row.childModuleCalls.some(record => record.kind === "response" && record.response.payload?.receipt?.receiptId === receipt.receiptId));
    assert.equal((await writer.queryCommitEntries("host-probe-call")).length, 0);
    const trace = await queryRuntimeTrace({root: resolve(output, "traces/allow")}, {
      workspaceId: "D-observation-audit", sessionId: "tcp-deployment-session", turnId: "tcp-deployment-run",
    });
    const links = trace.records.filter(record => record.name === "context.commit-linked" && record.data.receipt?.receiptId === receipt.receiptId);
    const mutations = trace.records.filter(record => record.name === "operation.applied" && record.data.receipt?.commitReceiptId === receipt.receiptId);
    assert.equal(links.length, 1);
    assert.equal(mutations.length, 1);
    assert.equal(mutations[0].data.attribution.actor, "M16.tool-projection");
    const start = entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId, transcript: writer, restoredEntries: entries});
    assert.equal(ledger.recover(start).resolution.outcome, "completed");
    assert.equal(entries.find(entry => entry.type === "turn_result").result.type, "success");
    assert.equal(row.childLifecycle.exitCode, 0);
    assert.throws(() => process.kill(row.childLifecycle.pid, 0), error => error.code === "ESRCH");
    const verified = {node: process.version, pid: process.pid, hostPid: row.hostPid, childPid: row.childLifecycle.pid,
      sandboxMode, permissionDecision: "allow", builtinExecuteCount: 1, sessionFsWriteAttempts: 1,
      target: path, targetExists: sandboxMode === "workspace-write", projectTargetExists: false,
      toolResultType: saved.raw.type, toolError: saved.raw.error?.code ?? null, modelRequests: 2,
      resultMatchesFactAndModel: true, receiptId: receipt.receiptId, contextLinks: links.length, M16Applies: mutations.length,
      sessionEntityOperationId: lifecycle.records[0].operationId, entityDurability: lifecycle.durability,
      entityQueryTiming: "before Gateway disposal; only create records captured", handleDisposals: 1, providerDisposals: 1,
      rawFactRuntimeCommits: facts.map(entry => entry.runtimeCommit ?? null), replay: "valid", loopOutcome: "completed",
      trace: {completeness: trace.completeness, reasons: trace.reasons},
      limitation: "Audit provider with real native world; no production nsjail, kernel or network-isolation acceptance"};
    await writeFile(target, JSON.stringify(verified, null, 2) + "\n");
    console.log(JSON.stringify(verified, null, 2));
  } finally { await writer.close(); }
  assert.equal(await readFile(row.transcriptPath, "utf8"), before);
}
