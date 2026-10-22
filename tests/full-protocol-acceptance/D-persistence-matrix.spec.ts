import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { createDurableElicitationChannel } from "../../src/agent/modules/interaction/durableElicitationChannel.js";
import { createDurablePermissionAuditRecorder } from "../../src/agent/modules/permission/durablePermissionAudit.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { SessionEventDraft } from "../../src/session/events/SessionEventStore.js";

for (const stage of ["question_started", "question_completed", "question_failed"] as const) {
  test(`D-C09 question durable ${stage} failure preserves owner error and never retries the answer`, async () => {
    const transcript = new InMemoryTranscriptWriter();
    const append = transcript.recordSessionEvent.bind(transcript);
    const writeError = new Error(`durable ${stage} failed`);
    transcript.recordSessionEvent = (sessionId: string, turnId: string, event: SessionEventDraft) => {
      if (event.type === stage) return Promise.reject(writeError);
      return append(sessionId, turnId, event);
    };
    const recorder = new AgentSessionEventRecorder(transcript);
    await recorder.startTurn("session", "turn");
    const store = new RuntimeEntityStore();
    const observation = new RuntimeObservation({ projectId: "project", sessionId: "session" }, store);
    let answers = 0;
    const answerError = new Error("answer failed");
    const channel = createDurableElicitationChannel({ askUser: async () => {
      answers++;
      if (stage === "question_failed") throw answerError;
      return { type: "answered", answers: {} };
    } }, recorder, { sessionId: "session", uuid: () => "question-operation", observation });
    const failure = await channel.askUser({ turnId: "turn", toolCallId: "call", toolName: "question", questions: [{
      question: "Choose?", header: "Choice", options: [{ label: "A", description: "A" }, { label: "B", description: "B" }],
    }] })
      .then(() => undefined, error => error);
    if (stage === "question_failed") {
      assert.ok(failure instanceof AggregateError);
      assert.deepEqual(failure.errors, [answerError, writeError]);
      assert.ok(store.query({ sessionId: "session", entityType: "interaction.question" }).records
        .some(row => (row.data.entityChange as { phase: string }).phase === "result_unknown"));
    } else assert.equal(failure, writeError);
    assert.equal(answers, stage === "question_started" ? 0 : 1);
    assert.equal(transcript.entries.filter(row => row.type === "question_completed").length, 0);
    assert.equal(store.query({ sessionId: "session", entityType: "interaction.question" }).records
      .filter(row => (row.data.entityChange as { phase: string }).phase === "confirmed").length, 0);
    await channel.dispose?.();
  });
}

test("D-C09 permission durable failure cannot emit confirmed or forward a fabricated durable result", async () => {
  const transcript = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(transcript);
  await recorder.startTurn("session", "turn");
  await recorder.recordModelRequest("session", "turn", { request: {} } as never);
  const append = transcript.recordSessionEvent.bind(transcript);
  const writeError = new Error("permission durable failed");
  transcript.recordSessionEvent = (sessionId, turnId, event) => event.type === "permission_completed"
    ? Promise.reject(writeError) : append(sessionId, turnId, event);
  const store = new RuntimeEntityStore();
  let delegated = 0;
  const audit = createDurablePermissionAuditRecorder({ recordTool: async () => {}, recordPermission: async () => { delegated++; } }, recorder,
    { sessionId: "session", observation: new RuntimeObservation({ projectId: "project", sessionId: "session" }, store) });
  await audit.recordPermissionStarted?.({ type: "permission_started", sessionId: "session", turnId: "turn", toolCallId: "call",
    operationId: "permission-operation", toolName: "write_file", mode: "default", createdAt: new Date().toISOString() });
  await assert.rejects(async () => audit.recordPermission({ type: "permission", sessionId: "session", turnId: "turn", toolCallId: "call",
    operationId: "permission-operation", toolName: "write_file", mode: "default", decision: "allow",
    reason: { type: "runtime", message: "test" }, createdAt: new Date().toISOString() }), error => error === writeError);
  assert.equal(delegated, 0);
  assert.equal(store.query({ sessionId: "session", entityType: "permission.decision" }).records.length, 1);
  assert.equal(transcript.entries.filter(row => row.type === "permission_completed").length, 0);
});
