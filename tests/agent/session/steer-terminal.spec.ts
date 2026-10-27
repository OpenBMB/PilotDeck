import assert from "node:assert/strict";
import test from "node:test";

import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { AgentTurnResult } from "../../../src/agent/protocol/result.js";
import { AgentLoopInput, AgentLoopRunResult } from "../../../src/agent/loop/AgentLoop.js";
import { KernelTestLoop as AgentLoop } from "../../helpers/agentLoopFixture.js";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { SteerMailbox } from "../../../src/agent/session/SteerMailbox.js";
import { TurnRunner } from "../../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import type { CanonicalMessage } from "../../../src/model/index.js";

test("terminal turns return accepted but unapplied guidance before completion", async () => {
  const result: AgentTurnResult = {
    type: "max_turns",
    sessionId: "session-1",
    turnId: "turn-1",
    stopReason: "max_turns",
    usage: {},
    permissionDenials: [],
    turns: 1,
    startedAt: "2026-08-26T00:00:00.000Z",
    completedAt: "2026-08-26T00:00:01.000Z",
  };
  const loop = {
    async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
      yield {
        type: "model_request_started",
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        model: "test-model",
        provider: "test-provider",
      };
      yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
      return { result, messages: input.turn.messages };
    },
    snapshotFileState: () => ({}),
  } as unknown as AgentLoop;
  const runner = new TurnRunner(
    loop,
    new InMemoryTranscriptWriter(),
    undefined,
    () => new Date("2026-08-26T00:00:01.000Z"),
    undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
  );
  const session = new AgentSession({
    sessionId: "session-1",
    turnRunner: runner,
    uuid: () => "turn-1",
  });
  const stream = session.submit({ type: "text", text: "Start" });

  let current = await stream.next();
  while (!current.done && current.value.type !== "model_request_started") {
    current = await stream.next();
  }
  assert.equal(current.done, false);
  assert.deepEqual(await session.steer({
    turnId: "turn-1",
    itemId: "queue-1",
    message: {
      role: "user",
      content: [{ type: "text", text: "Adjust direction" }],
    },
  }), { accepted: true });

  const unapplied = await stream.next();
  assert.equal(unapplied.done, false);
  assert.equal(unapplied.value?.type, "steer_unapplied");
  assert.equal(unapplied.value?.type === "steer_unapplied" ? unapplied.value.itemId : undefined, "queue-1");
  assert.deepEqual(await session.steer({
    turnId: "turn-1",
    itemId: "queue-2",
    message: {
      role: "user",
      content: [{ type: "text", text: "Too late" }],
    },
  }), { accepted: false, reason: "turn_closing" });

  const completed = await stream.next();
  assert.equal(completed.value?.type, "turn_completed");
  const ended = await stream.next();
  assert.equal(ended.value?.type, "session_ended");
  assert.equal((await stream.next()).done, true);
});

test("a partially persisted guidance batch retains the first durable receipt and fences the unknown remainder", async () => {
  class FailingSteerTranscript extends InMemoryTranscriptWriter {
    override recordDurableMessage(sessionId: string, turnId: string, message: CanonicalMessage) {
      if (message.metadata?.queueItemId === "queue-2") throw new Error("transcript unavailable");
      return super.recordDurableMessage(sessionId, turnId, message);
    }
  }

  const loop = {
    async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
      yield {
        type: "model_request_started",
        sessionId: input.turn.sessionId,
        turnId: input.turn.turnId,
        model: "test-model",
        provider: "test-provider",
      };
      for (const guidance of await input.host?.steer?.drainSteerMessages?.() ?? []) {
        await input.host?.steer?.persistSteerMessage?.(guidance.itemId, guidance.message);
        input.host?.steer?.onSteerApplied?.(guidance.itemId, guidance.message);
        yield {
          type: "steer_applied",
          sessionId: input.turn.sessionId,
          turnId: input.turn.turnId,
          itemId: guidance.itemId,
          message: guidance.message,
        };
      }
      assert.fail("the transcript write should stop the loop");
    },
    snapshotFileState: () => ({}),
  } as unknown as AgentLoop;
  const transcript = new FailingSteerTranscript();
  const runner = new TurnRunner(
    loop,
    transcript,
    undefined,
    () => new Date("2026-08-26T00:00:01.000Z"),
    undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
  );
  const session = new AgentSession({ sessionId: "session-1", turnRunner: runner, uuid: () => "turn-1" });
  const stream = session.submit({ type: "text", text: "Start" });

  let current = await stream.next();
  while (!current.done && current.value.type !== "model_request_started") current = await stream.next();
  assert.deepEqual(await session.steer({
    turnId: "turn-1",
    itemId: "queue-1",
    message: {
      role: "user",
      content: [{ type: "text", text: "Adjust direction" }],
      metadata: { queueItemId: "queue-1" },
    },
  }), { accepted: true });
  assert.deepEqual(await session.steer({
    turnId: "turn-1",
    itemId: "queue-2",
    message: {
      role: "user",
      content: [{ type: "text", text: "Then use CSS" }],
      metadata: { queueItemId: "queue-2" },
    },
  }), { accepted: true });

  const remaining: AgentEvent[] = [];
  await assert.rejects(async () => {
    while (true) {
      const next = await stream.next();
      if (next.done) break;
      remaining.push(next.value);
    }
  }, { code: "AGENT_LOOP_RESULT_UNKNOWN" });
  const remainingTypes = remaining.map((event) => event.type);
  assert.deepEqual(
    remaining.filter((event) => event.type === "steer_applied").map((event) => event.itemId),
    ["queue-1"],
  );
  assert.equal(remainingTypes.includes("turn_completed"), false);
  assert.equal(remainingTypes.includes("steer_unapplied"), false, "uncertain durable input cannot be returned for replay");
  assert.deepEqual(transcript.entries.filter(entry => entry.type === "durable_message")
    .map(entry => entry.type === "durable_message" ? entry.message.metadata?.queueItemId : undefined), ["queue-1"]);
  assert.deepEqual(session.snapshot().messages.filter(message => message.metadata?.queueItemId), [],
    "a failed turn cannot publish its unsettled Context projection");
});


test("closing the turn iterator discards claimed, offered and pending steer without leaving mailbox state", async () => {
  const discarded: string[] = [];
  const mailbox = new SteerMailbox({ recordMutation: (_turnId, mutation) => {
    if (mutation.mutation === "discard") discarded.push(mutation.itemId);
  } });
  const message = (text: string): CanonicalMessage => ({ role: "user", content: [{ type: "text", text }] });
  let loopClosed = false;
  const loop = {
    async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
      try {
        const steers = await input.host!.steer!.drainSteerMessages!();
        // Consumer closure returns all unapplied guidance, including claimed input.
        yield { type: "model_request_started", sessionId: "s", turnId: "t", provider: "test", model: "test" };
        assert.fail("consumer must close the iterator");
      } finally {
        loopClosed = true;
      }
    },
    snapshotFileState: () => ({}),
  } as unknown as AgentLoop;
  const runner = new TurnRunner(loop, new InMemoryTranscriptWriter(), undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  const stream = runner.run({
    sessionId: "s", turnId: "t", messages: [], input: { type: "text", text: "start" },
    steer: {
      open: () => {
        mailbox.start("t");
        // enqueue and drain use the same operation queue; no timer is needed.
        void mailbox.enqueue("t", { itemId: "claimed", message: message("claimed") });
        void mailbox.enqueue("t", { itemId: "offered", message: message("offered") });
      },
      drain: () => mailbox.drain("t"),
      drainOrClose: () => mailbox.drainOrClose("t"),
      claim: (id) => mailbox.claim("t", id),
      ack: (id) => mailbox.ack("t", id),
      close: () => mailbox.close("t"),
    },
  });
  let next = await stream.next();
  while (!next.done && next.value.type !== "model_request_started") next = await stream.next();
  assert.equal(next.done, false);
  await mailbox.enqueue("t", { itemId: "pending", message: message("pending") });
  await stream.return(undefined as never);
  assert.equal(loopClosed, true);
  assert.deepEqual(discarded, ["claimed", "offered", "pending"]);
  assert.deepEqual(await mailbox.close("t"), []);
  assert.deepEqual(await mailbox.enqueue("t", { itemId: "late", message: message("late") }),
    { accepted: false, reason: "turn_closing" });
});
