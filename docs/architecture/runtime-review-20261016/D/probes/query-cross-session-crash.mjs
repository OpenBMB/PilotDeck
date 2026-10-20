import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {readFile, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const load = path => import(pathToFileURL(resolve(root, path)));
const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");
const {replayTranscriptEntries} = await load("src/session/transcript/TranscriptReplay.ts");
const {ContextStore, validateCompletedToolProjection} = await load("src/agent/runtime/context/ContextStore.ts");
const runs = process.argv.slice(2);
assert(runs.length > 0);
for (const run of runs) {
  assert(["cross-session-permission-crash", "cross-session-permission-crash-delayed"].includes(run));
  const output = resolve(here, "../artifacts", run);
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const result = JSON.parse(await readFile(resolve(output, "result.json"), "utf8"));
  assert.equal(result.pending.length, 2);
  assert.equal(result.crash.lateAnswer.delivered, true);
  assert.deepEqual(result.crash.writesBeforeLateAnswer, []);
  for (const id of ["A", "B"]) assert.equal(result.crash.pendingAfterExit[id].requests.length, 1);
  assert.equal(result.executions.length, 2);
  assert.equal(result.provider.writes.length, 2);
  assert(result.settled.every(entry => entry.status === "fulfilled"));
  const reports = [];
  const projectRoot = resolve(output, "project");
  for (const id of ["A", "B"]) {
    const sessionId = `D-cross-permission-${id}`;
    const turnId = `D-cross-permission-turn-${id}`;
    const binding = result.provider.bindings.find(binding => binding.sessionKey === sessionId);
    const storage = createAgentProjectSessionStorage({projectRoot, pilotHome: projectRoot, sessionId});
    const before = await readFile(storage.transcriptPath, "utf8");
    try {
      const {entries} = await storage.restore();
      const counts = Object.fromEntries([...new Set(entries.map(entry => entry.type))].map(type => [type, entries.filter(entry => entry.type === type).length]));
      assert.equal(counts.permission_started, 1);
      assert.equal(counts.permission_completed, 1);
      const permission = entries.find(entry => entry.type === "permission_completed");
      assert.equal(permission.decision, "allow");
      const decisions = result.decisions.filter(entry => entry.cwd === binding.storage.workspace);
      assert.equal(decisions.length, 1);
      assert.equal(decisions[0].value.type, "ask");
      const executions = result.executions.filter(entry => entry.cwd === binding.storage.workspace);
      assert.equal(executions.length, 1);
      const file = resolve(binding.storage.workspace, "cross-session-effect.txt");
      assert.equal(await readFile(file, "utf8"), `D session ${id} effect\n`);
      const fact = entries.find(entry => entry.type === "tool_result");
      assert.equal(counts.tool_result, 1);
      assert.equal(fact.result.type, "success");
      assert.equal(fact.runtimeCommit, undefined);
      const start = entries.find(entry => entry.type === "agent_loop_operation_started");
      const ledger = new SessionAgentLoopOperationLedger({sessionId, transcript: storage.transcript, restoredEntries: entries});
      const recovery = ledger.recover(start);
      const turn = entries.find(entry => entry.type === "turn_result");
      assert.equal(counts.turn_result, 1);
      assert((await storage.transcript.queryCommitEntries(turn.runtimeCommit.operationId)).some(entry => entry.entryId === turn.entryId));
      const child = result.children.find(child => result.calls.some(call => call.pid === child.pid && call.kind === "execute" && call.operationId === turnId));
      assert(child);
      const calls = result.calls.filter(call => call.pid === child.pid);
      const batches = calls.filter(call => call.kind === "request" && call.call.payload?.operation === "execute_batch");
      assert.equal(batches.length, 1);
      const requests = result.modelRequests.filter(request => request.id === id);
      const projection = replayTranscriptEntries(entries);
      let constructorError = null;
      let completedProjectionError = null;
      try {new ContextStore(projection.messages);} catch (error) {constructorError = error.message;}
      try {validateCompletedToolProjection(projection.messages);} catch (error) {completedProjectionError = error.message;}
      const saved = entries.filter(entry => entry.type === "tool_result_message");
      if (id === "A") {
        assert.equal(child.pid, result.crash.pid);
        assert.equal(child.exitCode, undefined);
        assert.equal(recovery.state, "result_unknown");
        assert.equal(turn.result.type, "error");
        assert.equal(saved.length, 0);
        assert.equal(requests.length, 1);
        assert(!calls.some(call => call.kind === "response" && call.requestId === batches[0].call.requestId));
        assert.equal((await storage.transcript.queryCommitEntries("D-shared-write-call")).length, 0);
        assert(Date.parse(fact.createdAt) >= Date.parse(result.crash.confirmedAbsentAt));
        assert(Date.parse(permission.createdAt) >= Date.parse(result.crash.confirmedAbsentAt));
      } else {
        assert.equal(child.exitCode, 0);
        assert.equal(recovery.state, "terminal");
        assert.equal(turn.result.type, "success");
        assert.equal(saved.length, 1);
        assert.equal(requests.length, 2);
        const visible = requests[1].request.messages.flatMap(message => message.content).find(block => block.type === "tool_result");
        assert.deepEqual(visible.raw, fact.result);
        assert.deepEqual(saved[0].message.content.find(block => block.type === "tool_result").raw, fact.result);
        assert(calls.some(call => call.kind === "response" && call.response.payload?.receipt?.receiptId === saved[0].runtimeCommit.receiptId));
        assert((await storage.transcript.queryCommitEntries(saved[0].runtimeCommit.operationId)).some(entry => entry.entryId === saved[0].entryId));
        assert.equal(constructorError, null);
        assert.equal(completedProjectionError, null);
      }
      reports.push({id, childPid: child.pid, lifecycleExitCode: child.exitCode ?? null, counts,
        finalPermission: permission.decision, factType: fact.result.type, factAt: fact.createdAt, factHasReceipt: false,
        recoveryState: recovery.state, hostTurn: turn.result.type, turnReceipt: turn.runtimeCommit.receiptId,
        savedResultMessages: saved.length, actualModelRequests: requests.length, constructorError, completedProjectionError,
        diagnostics: projection.diagnostics});
    } finally {await storage.dispose();}
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  }
  assert(!existsSync(resolve(projectRoot, "cross-session-effect.txt")));
  for (const pid of [result.pid, ...result.children.map(child => child.pid)]) {
    assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
  }
  const report = {pid: process.pid, node: process.version, hostPid: result.pid, crash: result.crash,
    actualWrites: {A: 1, B: 1}, projectFileAbsent: true, reports,
    limitation: "Explicit late allow after observed child death; no unauthorized write, production nsjail, business retry or general disconnect cleanup acceptance"};
  await writeFile(target, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({run, pid: process.pid, crash: result.crash, reports}, null, 2));
}
