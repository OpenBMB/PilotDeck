import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { SopNodeSessions, sopNodeSessionId, sopNodeSidechainId } from "../../src/sop/staffdeck/SopNodeSessions.js";
import { createAgentProjectSessionStorage, createSubagentProjectSessionStorage,
  type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { TurnRunner, type AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import type { AgentTurnResult } from "../../src/agent/protocol/result.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "a-sop-node-recovery-"));
  const parentSessionId = "parent";
  const sessionId = sopNodeSessionId(parentSessionId, "skill", "node");
  const options = { projectRoot: root, pilotHome: root, parentSessionId, sessionId,
    sidechainId: sopNodeSidechainId("skill", "node") };
  let executions = 0;
  const runner: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run(input) {
      executions++;
      return { result: success(input.turn.sessionId, input.turn.turnId), messages: input.turn.messages };
    },
  };
  return { root, parentSessionId, sessionId, options, runner, executions: () => executions };
}

function success(sessionId: string, turnId: string): AgentTurnResult {
  return { type: "success", sessionId, turnId, stopReason: "completed", usage: {}, permissionDenials: [],
    turns: 1, startedAt: "2026-10-22T00:00:00Z", completedAt: "2026-10-22T00:00:01Z" };
}

const identity = { runId: "old-run", operationId: "old-operation", requestId: "old-request",
  binding: { moduleInstanceId: "module", connectionGeneration: "old-generation" } };

for (const pending of ["turn", "incomplete-operation", "unknown-operation", "legacy-input", "queued-input"] as const) {
  test(`SOP cold node refuses ${pending} without execution or transcript changes`, async t => {
    const f = await fixture(t);
    const storage = createSubagentProjectSessionStorage(f.options);
    await storage.transcript.recordSessionMetadata(f.sessionId, "created", { parentSessionId: f.parentSessionId });
    if (pending === "legacy-input") {
      await storage.transcript.recordAcceptedInput(f.sessionId, "old-turn", [{ role: "user", content: [{ type: "text", text: "pending" }] }]);
    } else if (pending === "queued-input") {
      await storage.transcript.recordSessionEvent(f.sessionId, "old-turn", { type: "agent_turn_enqueued",
        itemId: "queued", input: { type: "text", text: "pending" }, submitOptions: {} });
    } else {
      await storage.transcript.recordSessionEvent(f.sessionId, "old-turn", { type: "turn_started" });
      if (pending !== "turn") {
        await storage.transcript.recordSessionEvent(f.sessionId, "old-turn", { type: "agent_loop_operation_started", ...identity });
        if (pending === "unknown-operation") {
          await storage.transcript.recordSessionEvent(f.sessionId, "old-turn", { type: "agent_loop_operation_terminal", ...identity,
            streamId: "stream", lastAppliedSequence: 0, outcome: "result_unknown" });
          // A closed host turn must not hide the unresolved operation.
          await storage.transcript.recordTurnResult(f.sessionId, "old-turn", success(f.sessionId, "old-turn"));
        }
      }
    }
    await storage.dispose();
    const before = await readFile(storage.transcriptPath, "utf8");
    const nodes = new SopNodeSessions({ cwd: f.root, stateRoot: f.root, runner: f.runner });
    t.after(async () => { try { await nodes.dispose(); } finally { await rm(f.root, { recursive: true, force: true }); } });
    for (let attempt = 0; attempt < 2; attempt++) {
      await assert.rejects(nodes.get(f.parentSessionId, "skill", "node"), (error: unknown) => {
        const failure = error as Error & { code: string; sessionId: string; unresolved: { kind: string; id: string }[] };
        assert.equal(failure.code, "AGENT_LOOP_RESULT_UNKNOWN");
        assert.equal(failure.sessionId, f.sessionId);
        assert.ok(failure.unresolved.length > 0);
        if (pending.includes("operation")) assert.ok(failure.unresolved.some(item => item.id === identity.operationId));
        return true;
      });
    }
    assert.equal(f.executions(), 0);
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
    // Rejection released the original storage lease rather than caching a ready node.
    const reader = createSubagentProjectSessionStorage(f.options);
    await reader.restore();
    await reader.dispose();
  });
}

test("SOP settled legacy node restores original history and continues with its own writer", async t => {
  const f = await fixture(t);
  const nodes = new SopNodeSessions({ cwd: f.root, stateRoot: f.root, runner: f.runner });
  const first = await nodes.get(f.parentSessionId, "skill", "node");
  for await (const event of first.session.submit({ type: "text", text: "first input" }, { turnId: "first" })) {
    if (event.type === "turn_completed") assert.equal(event.result.type, "success");
  }
  await nodes.dispose();
  const before = await readFile(first.storage.transcriptPath, "utf8");
  const cold = new SopNodeSessions({ cwd: f.root, stateRoot: f.root, runner: f.runner });
  t.after(async () => { try { await cold.dispose(); } finally { await rm(f.root, { recursive: true, force: true }); } });
  const restored = await cold.get(f.parentSessionId, "skill", "node");
  assert.equal(await readFile(restored.storage.transcriptPath, "utf8"), before);
  assert.match(JSON.stringify(restored.session.snapshot().messages), /first input/);
  for await (const event of restored.session.submit({ type: "text", text: "second input" }, { turnId: "second" })) {}
  const entries = (await restored.storage.persistence.load()).entries;
  assert.equal(f.executions(), 2);
  assert.equal(entries.filter(entry => entry.type === "turn_result").length, 2);
  assert.ok(entries.every(entry => entry.sessionId === f.sessionId));
  assert.ok(!entries.some(entry => entry.type === "session_metadata" && entry.metadata.sessionScope));
});

test("SOP unresolved child propagates unknown through the parent without a false terminal", async t => {
  const f = await fixture(t);
  const original = createSubagentProjectSessionStorage(f.options);
  await original.transcript.recordSessionMetadata(f.sessionId, "created", { parentSessionId: f.parentSessionId });
  await original.transcript.recordSessionEvent(f.sessionId, "old-turn", { type: "turn_started" });
  await original.transcript.recordSessionEvent(f.sessionId, "old-turn", { type: "agent_loop_operation_started", ...identity });
  await original.transcript.recordSessionEvent(f.sessionId, "old-turn", { type: "agent_loop_operation_terminal", ...identity,
    streamId: "stream", lastAppliedSequence: 0, outcome: "result_unknown" });
  await original.dispose();
  const before = await readFile(original.transcriptPath, "utf8");
  const parent = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: f.parentSessionId });
  const nodes = new SopNodeSessions({ cwd: f.root, stateRoot: f.root, runner: f.runner });
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run() {
      await nodes.get(f.parentSessionId, "skill", "node");
      throw new Error("unresolved child was incorrectly admitted");
    },
  };
  const runner = new TurnRunner(loop, parent.transcript, undefined, undefined, undefined,
    { cwd: f.root, transcriptPath: parent.transcriptPath, collectFileArtifacts: false });
  t.after(async () => {
    try { await runner.dispose(); await nodes.dispose(); await parent.dispose(); }
    finally { await rm(f.root, { recursive: true, force: true }); }
  });
  const events: AgentEvent[] = [];
  await assert.rejects(async () => {
    for await (const event of runner.run({ sessionId: f.parentSessionId, turnId: "new-parent-turn", messages: [],
      input: { type: "text", text: "continue node" } })) events.push(event);
  }, { code: "AGENT_LOOP_RESULT_UNKNOWN" });
  assert.ok(!events.some(event => event.type === "turn_completed" || event.type === "turn_failed"));
  assert.ok(!(await parent.persistence.load()).entries.some(entry => entry.type === "turn_result"));
  assert.equal(f.executions(), 0);
  assert.equal(await readFile(original.transcriptPath, "utf8"), before);
});

test("SOP recovery still refuses a mismatched parent without rewriting metadata", async t => {
  const f = await fixture(t);
  const original = createSubagentProjectSessionStorage(f.options);
  await original.transcript.recordSessionMetadata(f.sessionId, "created", { parentSessionId: "other-parent" });
  await original.dispose();
  const before = await readFile(original.transcriptPath, "utf8");
  const nodes = new SopNodeSessions({ cwd: f.root, stateRoot: f.root, runner: f.runner });
  t.after(async () => { try { await nodes.dispose(); } finally { await rm(f.root, { recursive: true, force: true }); } });
  await assert.rejects(nodes.get(f.parentSessionId, "skill", "node"), /SOP_NODE_PARENT_MISMATCH/);
  assert.equal(await readFile(original.transcriptPath, "utf8"), before);
  assert.equal(f.executions(), 0);
});

test("SOP dispose drains an admitted creation and never publishes a late node", async t => {
  const f = await fixture(t);
  const parent = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: f.parentSessionId });
  t.after(async () => { try { await parent.dispose(); } finally { await rm(f.root, { recursive: true, force: true }); } });
  let releaseRestore!: () => void;
  const gate = new Promise<void>(resolve => { releaseRestore = resolve; });
  let announceRestore!: () => void;
  const entered = new Promise<void>(resolve => { announceRestore = resolve; });
  let created = 0;
  let closed = 0;
  const storageProxy = { createSidechainStorage(input: Parameters<typeof parent.createSidechainStorage>[0]) {
    created++;
    const child = parent.createSidechainStorage(input);
    const restore = child.restore.bind(child);
    const dispose = child.dispose.bind(child);
    child.restore = async () => { announceRestore(); await gate; return restore(); };
    child.dispose = async () => { closed++; await dispose(); };
    return child;
  } } as AgentProjectSessionStorage;
  const nodes = new SopNodeSessions({ cwd: f.root, stateRoot: f.root, runner: f.runner, storage: storageProxy });
  const creation = nodes.get(f.parentSessionId, "skill", "node");
  const rejected = assert.rejects(creation, /disposing|disposed/);
  assert.equal(nodes.get(f.parentSessionId, "skill", "node"), creation);
  await entered;
  let drained = false;
  const disposal = nodes.dispose().then(() => { drained = true; });
  await Promise.resolve();
  assert.equal(drained, false);
  releaseRestore();
  await rejected;
  await disposal;
  assert.equal(created, 1);
  assert.equal(closed, 1);
  assert.equal(f.executions(), 0);
});

test("SOP dispose attempts every session and storage once, preserving all failures", async t => {
  const f = await fixture(t);
  const parent = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: f.parentSessionId });
  t.after(async () => { try { await parent.dispose(); } finally { await rm(f.root, { recursive: true, force: true }); } });
  const storages: AgentProjectSessionStorage[] = [];
  const order: string[] = [];
  const failureOne = new Error("first session cleanup failed");
  const failureTwo = new Error("second storage cleanup failed");
  const storageProxy = { createSidechainStorage(input: Parameters<typeof parent.createSidechainStorage>[0]) {
    const storage = parent.createSidechainStorage(input);
    const dispose = storage.dispose.bind(storage);
    const index = storages.length;
    storages.push(storage);
    storage.dispose = async () => {
      order.push(`storage-${index}`);
      await dispose();
      if (index === 1) throw failureTwo;
    };
    return storage;
  } } as AgentProjectSessionStorage;
  const nodes = new SopNodeSessions({ cwd: f.root, stateRoot: f.root, runner: f.runner, storage: storageProxy });
  const sessions = [];
  for (const node of ["first", "second", "third"]) sessions.push((await nodes.get(f.parentSessionId, "skill", node)).session);
  for (const [index, session] of sessions.entries()) {
    const dispose = session.dispose.bind(session);
    session.dispose = async () => {
      order.push(`session-${index}`);
      await dispose();
      if (index === 0) throw failureOne;
    };
  }
  const disposal = nodes.dispose();
  const repeated = nodes.dispose();
  const outcomes = await Promise.allSettled([disposal, repeated]);
  for (const outcome of outcomes) {
    assert.equal(outcome.status, "rejected");
    if (outcome.status !== "rejected") assert.fail("cleanup failures were lost");
    assert.ok(outcome.reason instanceof AggregateError);
    assert.deepEqual(outcome.reason.errors, [failureOne, failureTwo]);
  }
  assert.equal(disposal, repeated);
  assert.deepEqual(order, ["session-0", "storage-0", "session-1", "storage-1", "session-2", "storage-2"]);
  await assert.rejects(nodes.get(f.parentSessionId, "skill", "fourth"), /disposed|disposing/i);
  assert.equal(storages.length, 3);
});
