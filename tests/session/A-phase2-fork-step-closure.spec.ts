import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { forkWebSession } from "../../src/web/server/forkSession.js";
import { SessionAgentLoopOperationLedger } from "../../src/agent/modules/transport/sessionOperationLedger.js";

const createdAt = "2026-10-20T13:00:00.000Z";
function result(sessionId: string, turnId: string) {
  return { type: "success" as const, sessionId, turnId, stopReason: "completed" as const,
    usage: {}, permissionDenials: [], turns: 1, startedAt: createdAt, completedAt: createdAt };
}

for (const laterStep of [false, true]) {
  test(`assistant fork retains its original open-step closure through cold restore${laterStep ? " without future step facts" : ""}`, async t => {
    const root = await mkdtemp(join(tmpdir(), "A-fork-step-closure-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const options = { projectRoot: root, pilotHome: root, now: () => new Date(createdAt) };
    const sourceId = "web:source";
    const source = createAgentProjectSessionStorage({ ...options, sessionId: sourceId });
    try {
      await source.restore();
      await source.transcript.recordSessionEvent(sourceId, "turn", { type: "turn_started" });
      await source.transcript.recordAcceptedInput(sourceId, "turn", [
        { role: "user", content: [{ type: "text", text: "original question" }] },
      ]);
      await source.transcript.recordSessionEvent(sourceId, "turn", { type: "step_started", step: 1 });
      await source.transcript.recordDurableMessage(sourceId, "turn", {
        role: "assistant", content: [{ type: "text", text: "selected answer" }],
      });
      await source.transcript.recordSessionEvent(sourceId, "turn", { type: "step_completed", step: 1, outcome: "completed" });
      if (laterStep) {
        await source.transcript.recordSessionEvent(sourceId, "turn", { type: "step_started", step: 2 });
        await source.transcript.recordDurableMessage(sourceId, "turn", {
          role: "assistant", content: [{ type: "text", text: "later answer must be dropped" }],
        });
        await source.transcript.recordSessionEvent(sourceId, "turn", { type: "step_completed", step: 2, outcome: "completed" });
      }
      await source.transcript.recordTurnResult(sourceId, "turn", result(sourceId, "turn"));
      const original = (await source.persistence.load()).entries;
      const selected = original.find(entry => entry.type === "assistant_message");
      const completion = original.find(entry => entry.type === "step_completed" && entry.step === 1);
      assert.ok(selected?.entryId);
      assert.ok(completion?.entryId);
      await source.dispose();

      const fork = await forkWebSession({ sessionKey: sourceId, fromEntryId: selected.entryId }, options);
      const cold = createAgentProjectSessionStorage({ ...options, sessionId: fork.newSessionKey });
      try {
        await cold.restore();
        const entries = (await cold.persistence.load()).entries;
        const completed = entries.filter(entry => entry.type === "step_completed");
        assert.deepEqual(completed.map(entry => entry.entryId), [completion.entryId]);
        assert.deepEqual(completed[0], { ...completion, sessionId: fork.newSessionKey });
        assert.ok(entries.findIndex(entry => entry.entryId === selected.entryId)
          < entries.findIndex(entry => entry.entryId === completion.entryId));
        assert.ok(entries.findIndex(entry => entry.entryId === completion.entryId)
          < entries.findIndex(entry => entry.type === "turn_result"));
        assert.equal(entries.some(entry => entry.type === "step_started" && entry.step === 2), false);
        assert.deepEqual(entries.flatMap(entry => entry.type === "assistant_message" ? [entry.message.content] : []), [
          [{ type: "text", text: "selected answer" }],
        ]);
        assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
        assert.deepEqual((await source.persistence.load()).entries, original);
        await cold.transcript.recordSessionEvent(fork.newSessionKey, "followup", { type: "turn_started" });
        await cold.transcript.recordAcceptedInput(fork.newSessionKey, "followup", [
          { role: "user", content: [{ type: "text", text: "continue" }] },
        ]);
        await cold.transcript.recordTurnResult(fork.newSessionKey, "followup", result(fork.newSessionKey, "followup"));
        assert.equal((await cold.persistence.load()).entries.filter(entry => entry.type === "turn_result").length, 2);
      } finally {
        await cold.dispose();
      }
    } finally {
      await source.dispose();
    }
  });
}

test("assistant fork does not invent missing completion facts in an original crash tail", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-fork-open-tail-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, now: () => new Date(createdAt) };
  const source = createAgentProjectSessionStorage({ ...options, sessionId: "web:crash" });
  try {
    await source.restore();
    await source.transcript.recordSessionEvent("web:crash", "turn", { type: "turn_started" });
    await source.transcript.recordAcceptedInput("web:crash", "turn", [
      { role: "user", content: [{ type: "text", text: "question" }] },
    ]);
    await source.transcript.recordSessionEvent("web:crash", "turn", { type: "step_started", step: 1 });
    await source.transcript.recordDurableMessage("web:crash", "turn", {
      role: "assistant", content: [{ type: "text", text: "answer before crash" }],
    });
    const original = (await source.persistence.load()).entries;
    const selected = original.find(entry => entry.type === "assistant_message");
    assert.ok(selected?.entryId);
    await source.dispose();
    const fork = await forkWebSession({ sessionKey: "web:crash", fromEntryId: selected.entryId }, options);
    const cold = createAgentProjectSessionStorage({ ...options, sessionId: fork.newSessionKey });
    try {
      await cold.restore();
      const entries = (await cold.persistence.load()).entries;
      assert.equal(entries.filter(entry => entry.type === "step_started").length, 1);
      assert.equal(entries.some(entry => entry.type === "step_completed" || entry.type === "turn_result"), false);
      assert.deepEqual((await source.persistence.load()).entries, original);
    } finally {
      await cold.dispose();
    }
  } finally {
    await source.dispose();
  }
});

test("fork cold ledger restores carried terminal identity and leaves the cut operation incomplete", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-fork-ledger-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, now: () => new Date(createdAt) };
  const sourceId = "web:ledger";
  const source = createAgentProjectSessionStorage({ ...options, sessionId: sourceId });
  const identity = (turnId: string) => ({ sessionId: sourceId, turnId, runId: `run-${turnId}`,
    operationId: `operation-${turnId}`, requestId: `request-${turnId}`,
    binding: { moduleInstanceId: "loop", connectionGeneration: "generation" } });
  try {
    await source.restore();
    const ledger = new SessionAgentLoopOperationLedger({ sessionId: sourceId, transcript: source.transcript });
    for (const turnId of ["previous", "cut"]) {
      await source.transcript.recordSessionEvent(sourceId, turnId, { type: "turn_started" });
      await source.transcript.recordAcceptedInput(sourceId, turnId, [
        { role: "user", content: [{ type: "text", text: turnId }] },
      ]);
      await ledger.start(identity(turnId));
      await ledger.accept({ ...identity(turnId), streamId: `stream-${turnId}` });
      await source.transcript.recordSessionEvent(sourceId, turnId, { type: "step_started", step: 1 });
      await source.transcript.recordDurableMessage(sourceId, turnId, {
        role: "assistant", content: [{ type: "text", text: `answer-${turnId}` }],
      });
      await ledger.terminal({ ...identity(turnId), streamId: `stream-${turnId}`, lastAppliedSequence: 2,
        outcome: "completed", result: result(sourceId, turnId), messages: [] });
      await source.transcript.recordSessionEvent(sourceId, turnId, { type: "step_completed", step: 1, outcome: "completed" });
      await source.transcript.recordTurnResult(sourceId, turnId, result(sourceId, turnId));
    }
    const original = (await source.persistence.load()).entries;
    const selected = original.find(entry => entry.type === "assistant_message" && entry.turnId === "cut");
    const terminal = original.find(entry => entry.type === "agent_loop_operation_terminal" && entry.turnId === "previous");
    assert.ok(selected?.entryId);
    assert.ok(terminal?.type === "agent_loop_operation_terminal" && terminal.result);
    await source.dispose();
    const fork = await forkWebSession({ sessionKey: sourceId, fromEntryId: selected.entryId }, options);
    const cold = createAgentProjectSessionStorage({ ...options, sessionId: fork.newSessionKey });
    try {
      await cold.restore();
      const entries = (await cold.persistence.load()).entries;
      const restored = new SessionAgentLoopOperationLedger({ sessionId: fork.newSessionKey,
        transcript: cold.transcript, restoredEntries: entries });
      const carried = entries.find(entry => entry.entryId === terminal.entryId);
      assert.deepEqual(carried, { ...terminal, sessionId: fork.newSessionKey,
        result: { ...terminal.result, sessionId: fork.newSessionKey } });
      assert.equal(restored.recover({ ...identity("previous"), sessionId: fork.newSessionKey })?.state, "terminal");
      assert.deepEqual(restored.recover({ ...identity("cut"), sessionId: fork.newSessionKey }), { state: "incomplete" });
      assert.equal(entries.some(entry => entry.type === "agent_loop_operation_terminal" && entry.turnId === "cut"), false);
      assert.ok(entries.every(entry => entry.type !== "turn_result" || entry.result.sessionId === fork.newSessionKey));
      assert.deepEqual((await source.persistence.load()).entries, original);
    } finally { await cold.dispose(); }
  } finally { await source.dispose(); }
});
