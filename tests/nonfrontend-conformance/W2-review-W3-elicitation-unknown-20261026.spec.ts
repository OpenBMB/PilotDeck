import assert from "node:assert/strict";
import test from "node:test";
import { createDurableElicitationChannel } from "../../src/agent/modules/interaction/durableElicitationChannel.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import type { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import type { PilotDeckElicitationAnswer, PilotDeckElicitationChannel } from "../../src/tool/elicitation/PilotDeckElicitationChannel.js";

const request = {
  turnId: "turn", toolCallId: "call", toolName: "ask",
  questions: [{ question: "Which?", header: "Choice", options: [] }],
};
type Recorder = Pick<AgentSessionEventRecorder, "recordQuestionStarted" | "recordQuestionCompleted" | "recordQuestionFailed">;
function fixture(delegate: PilotDeckElicitationChannel, recorder: Recorder) {
  const phases: unknown[] = [];
  const observation = new RuntimeObservation({ projectId: "project", sessionId: "session" }, {
    emit: row => {
      if (row.name === "interaction.question") {
        phases.push((row.data.entityChange as { phase: string }).phase);
      }
    },
  });
  const channel = createDurableElicitationChannel(delegate, recorder as AgentSessionEventRecorder, {
    sessionId: "session", uuid: () => "question", observation,
  });
  return { channel, phases };
}

for (const type of ["answered", "cancelled"] as const) {
  test(`reviewer ${type} completion ACK unknown preserves original error without failed receipt or reask`, async () => {
    const original = Object.assign(new Error("completion ACK unknown"), { code: "RESULT_UNKNOWN" });
    const calls: string[] = [];
    const answer: PilotDeckElicitationAnswer = type === "answered"
      ? { type, answers: { "Which?": "A" } } : { type, reason: "declined" };
    const { channel, phases } = fixture({ async askUser(input) {
      assert.equal(input, request); calls.push("ask"); return answer;
    } }, {
      async recordQuestionStarted() { calls.push("started"); },
      async recordQuestionCompleted(_session, _turn, draft) {
        calls.push("completed"); assert.equal(draft.status, type); throw original;
      },
      async recordQuestionFailed() { calls.push("failed"); },
    });
    await assert.rejects(channel.askUser(request), error => error === original);
    assert.equal(original.code, "RESULT_UNKNOWN");
    assert.deepEqual(calls, ["started", "ask", "completed"]);
    assert.deepEqual(phases, ["started", "result_unknown"]);
  });
}

test("reviewer successful answer returns original identity after one confirmed terminal receipt", async () => {
  const answer = { type: "answered" as const, answers: { "Which?": "A" } };
  const calls: string[] = [];
  const { channel, phases } = fixture({ async askUser() { calls.push("ask"); return answer; } }, {
    async recordQuestionStarted() { calls.push("started"); },
    async recordQuestionCompleted(_session, _turn, draft) {
      calls.push("completed"); assert.equal(draft.status, "answered");
      assert.equal("answers" in draft, false);
    },
    async recordQuestionFailed() { assert.fail("answered delivery is not a failed question"); },
  });
  assert.equal(await channel.askUser(request), answer);
  assert.deepEqual(calls, ["started", "ask", "completed"]);
  assert.deepEqual(phases, ["started", "confirmed"]);
});

test("reviewer actual ask failure keeps original rejection and records failed exactly once", async () => {
  const original = new Error("ask transport rejected");
  const calls: string[] = [];
  const { channel, phases } = fixture({ async askUser() { calls.push("ask"); throw original; } }, {
    async recordQuestionStarted() { calls.push("started"); },
    async recordQuestionCompleted() { assert.fail("no delivered answer"); },
    async recordQuestionFailed(_session, _turn, draft) {
      calls.push("failed"); assert.equal(draft.error, original.message);
    },
  });
  await assert.rejects(channel.askUser(request), error => error === original);
  assert.deepEqual(calls, ["started", "ask", "failed"]);
  assert.deepEqual(phases, ["started", "failed"]);
});

test("reviewer ask and failure receipt rejections retain both originals and unknown without reask", async () => {
  const original = new Error("ask transport rejected");
  const receiptError = Object.assign(new Error("failure ACK unknown"), { code: "RESULT_UNKNOWN" });
  const calls: string[] = [];
  const { channel, phases } = fixture({ async askUser() { calls.push("ask"); throw original; } }, {
    async recordQuestionStarted() { calls.push("started"); },
    async recordQuestionCompleted() { assert.fail("no delivered answer"); },
    async recordQuestionFailed() { calls.push("failed"); throw receiptError; },
  });
  await assert.rejects(channel.askUser(request), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.errors[0], original); assert.equal(error.errors[1], receiptError);
    return true;
  });
  assert.deepEqual(calls, ["started", "ask", "failed"]);
  assert.deepEqual(phases, ["started", "result_unknown"]);
});

test("reviewer rejected start receipt never asks or fabricates a terminal receipt", async () => {
  const original = Object.assign(new Error("start ACK unknown"), { code: "RESULT_UNKNOWN" });
  const { channel, phases } = fixture({ async askUser() { assert.fail("start was not confirmed"); } }, {
    async recordQuestionStarted() { throw original; },
    async recordQuestionCompleted() { assert.fail("no delivered answer"); },
    async recordQuestionFailed() { assert.fail("no ask failure"); },
  });
  await assert.rejects(channel.askUser(request), error => error === original);
  assert.deepEqual(phases, []);
});
