import assert from "node:assert/strict";
import test from "node:test";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { LifecycleRuntime } from "../../../src/lifecycle/index.js";
import type { AgentTurnResult } from "../../../src/agent/protocol/result.js";
import type { LifecycleDispatchInput } from "../../../src/lifecycle/index.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";

function fixture(failHook?: string, failSave = false, executionError?: Error, aborted = false, applySteer = false) {
  const calls: string[] = []; const saved: AgentTurnResult[] = []; let fail = failHook; let closed = 0;
  class Hooks extends LifecycleRuntime {
    override async dispatch(input: LifecycleDispatchInput) {
      calls.push(input.event);
      if (input.event === fail) { fail = undefined; throw new Error(`failed ${input.event}`); }
      return { effects: [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
    }
  }
  class Writer extends InMemoryTranscriptWriter {
    override recordTurnResult(sessionId: string, turnId: string, result: AgentTurnResult) {
      calls.push("save"); saved.push(result);
      if (failSave) throw new Error("result storage unavailable");
      return super.recordTurnResult(sessionId, turnId, result);
    }
  }
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run(input) {
      calls.push("model");
      const result: AgentTurnResult = { type: aborted ? "aborted" : "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
        stopReason: aborted ? "aborted_streaming" : "completed", usage: {}, permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now" };
      try {
        yield { type: "model_request_started", sessionId: result.sessionId, turnId: result.turnId, provider: "p", model: "m" };
        if (applySteer) {
          for (const steer of await input.host?.steer?.drainSteerMessages?.() ?? []) {
            await input.host?.steer?.persistSteerMessage?.(steer.itemId, steer.message);
            input.host?.steer?.onSteerApplied?.(steer.itemId, steer.message);
            yield { type: "steer_applied", sessionId: result.sessionId, turnId: result.turnId, itemId: steer.itemId, message: steer.message };
          }
        }
        if (executionError) throw executionError;
        yield { type: "turn_completed", sessionId: result.sessionId, turnId: result.turnId, result };
        // A nonterminal event after the Loop result exposes the known-result shutdown path.
        yield { type: "user_prompt_submitted", sessionId: result.sessionId, turnId: result.turnId, prompt: "loop result known" };
        return { result, messages: input.turn.messages };
      } finally { closed++; }
    },
  };
  const writer = new Writer();
  const session = new AgentSession({ sessionId: "s", lifecycle: new Hooks(), turnRunner: new TurnRunner(loop, writer, undefined,
    undefined, undefined, { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false }) });
  const handle = new AgentHandle(session);
  return { session, handle, calls, saved, writer, closed: () => closed };
}

for (const hook of ["SessionStart", "Setup"]) test(`${hook} failure settles the host turn and allows reuse`, async () => {
  const f = fixture(hook);
  const events = [];
  for await (const event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) events.push(event);
  assert.equal(f.saved.length, 1); assert.equal(f.saved[0].type, "error");
  assert.equal(f.calls.includes("model"), false);
  assert.equal(f.calls.filter(call => call === "SessionEnd").length, 1);
  assert.equal(f.session.snapshot().currentTurnId, undefined); assert.equal(f.handle.inFlight, 0);
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
  for await (const _event of f.handle.submit({ type: "text", text: "again" }, { turnId: "second" })) {}
  assert.equal(f.saved[1].type, "success");
});

test("SessionEnd and state settlement precede public completion, retaining event order", async () => {
  const f = fixture(); const terminal = [];
  for await (const event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) {
    if (event.type === "turn_completed") {
      assert.deepEqual(f.calls.slice(-2), ["SessionEnd", "save"]);
      assert.equal(f.session.snapshot().currentTurnId, undefined);
      assert.equal(f.session.snapshot().status, "idle");
    }
    if (event.type === "turn_completed" || event.type === "session_ended") terminal.push(event.type);
  }
  assert.deepEqual(terminal, ["turn_completed", "session_ended"]);
});

test("SessionEnd exception commits one failed result with execution diagnostics", async () => {
  const f = fixture("SessionEnd");
  const events = [];
  for await (const event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) events.push(event);
  assert.equal(f.saved.length, 1); assert.equal(f.saved[0].type, "error");
  assert.match(f.saved[0].errors?.[0].message ?? "", /SessionEnd/);
  assert.equal((f.saved[0].errors?.[0].details as { executionResult: AgentTurnResult }).executionResult.type, "success");
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
});

test("execution failure remains primary when SessionEnd also throws", async () => {
  const f = fixture("SessionEnd", false, new Error("primary execution failure"));
  for await (const _event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) {}
  assert.equal(f.saved.length, 1);
  assert.equal(f.saved[0].type, "error");
  assert.equal(f.saved[0].errors?.[0].message, "primary execution failure");
  assert.match(f.saved[0].errors?.[1].message ?? "", /SessionEnd/);
  assert.equal(f.calls.filter(call => call === "SessionEnd").length, 1);
});

for (const code of ["AGENT_LOOP_RESULT_UNKNOWN", "RESULT_UNKNOWN"]) test(`${code} cleans up without committing a definitive result`, async () => {
  const unknown = Object.assign(new Error("sidecar result uncertain"), { code });
  const f = fixture(undefined, false, unknown);
  const events: AgentEvent[] = [];
  await assert.rejects(async () => {
    for await (const event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) events.push(event);
  }, error => error === unknown);
  assert.equal(f.saved.length, 0);
  assert.equal(events.some(event => event.type === "turn_completed"), false);
  assert.equal(f.calls.filter(call => call === "SessionEnd").length, 1);
  assert.equal(f.session.snapshot().currentTurnId, undefined);
  assert.equal(f.handle.inFlight, 0);
});

test("cancelled execution is committed once before completion", async () => {
  const f = fixture(undefined, false, undefined, true);
  for await (const event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) {
    if (event.type === "turn_completed") assert.equal(f.session.snapshot().status, "aborted");
  }
  assert.equal(f.saved.length, 1);
  assert.equal(f.saved[0].type, "aborted");
});

test("queued turn reuses its durable start and commits only once", async () => {
  const f = fixture();
  await f.session.enqueueTurn({
    itemId: "queued", turnId: "first", input: { type: "text", text: "queued" },
    submitOptions: {},
  });
  const turn = f.session.pendingTurns()[0];
  for await (const _event of f.session.submitQueuedTurn(turn)) {}
  assert.equal(f.writer.entries.filter(entry => entry.type === "turn_started").length, 1);
  assert.equal(f.saved.length, 1);
  assert.equal(f.calls.filter(call => call === "SessionStart").length, 1);
});

test("closing after a known Loop result finalizes it without yielding from finally", async () => {
  const f = fixture();
  const stream = f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" });
  while (true) {
    const next = await stream.next();
    assert.equal(next.done, false);
    if (!next.done && next.value.type === "user_prompt_submitted" && next.value.prompt === "loop result known") break;
  }
  assert.deepEqual(await stream.return(undefined), { value: undefined, done: true });
  assert.equal(f.saved.length, 1);
  assert.equal(f.saved[0].type, "success");
  assert.equal(f.closed(), 1);
  assert.equal(f.session.snapshot().currentTurnId, undefined);
  assert.equal(f.handle.inFlight, 0);
});

test("partial result persistence failure is not retried", async () => {
  const f = fixture();
  f.writer.recordTurnResult = (sessionId, turnId, result) => {
    f.saved.push(result);
    InMemoryTranscriptWriter.prototype.recordTurnResult.call(f.writer, sessionId, turnId, result);
    throw new Error("write acknowledged locally, durability uncertain");
  };
  await assert.rejects(async () => {
    for await (const _event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) {}
  }, /durability uncertain/);
  assert.equal(f.saved.length, 1);
  assert.equal(f.writer.entries.filter(entry => entry.type === "turn_result").length, 1);
  assert.equal(f.session.snapshot().status, "failed");
  assert.equal(f.handle.inFlight, 0);
});

test("closing at a durable Steer application closes the Loop and discards remaining messages", async () => {
  const f = fixture(undefined, false, undefined, false, true);
  const stream = f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" });
  while (true) {
    const next = await stream.next();
    if (!next.done && next.value.type === "model_request_started") break;
  }
  for (const itemId of ["applied", "remaining"]) {
    assert.deepEqual(await f.session.steer({ turnId: "first", itemId,
      message: { role: "user", content: [{ type: "text", text: itemId }], metadata: { queueItemId: itemId } },
    }), { accepted: true });
  }
  assert.equal((await stream.next()).value?.type, "steer_applied");
  await stream.return(undefined);
  assert.equal(f.saved.length, 0, "a Steer commit is not a known execution result");
  assert.equal(f.closed(), 1);
  assert.equal(f.calls.filter(call => call === "SessionEnd").length, 1);
  assert.equal(f.session.snapshot().currentTurnId, undefined);
  assert.equal(f.handle.inFlight, 0);
  assert.ok(f.writer.entries.some(entry => entry.type === "durable_message" && entry.message.metadata?.queueItemId === "applied"));
  assert.ok(f.writer.entries.some(entry => entry.type === "inbox_mutation" && entry.mutation === "discard" && entry.itemId === "remaining"));
  for await (const _event of f.handle.submit({ type: "text", text: "again" }, { turnId: "second" })) {}
  assert.equal(f.saved.length, 1);
});

test("failed result persistence is attempted once and never publishes confirmed completion", async () => {
  const f = fixture(undefined, true); const events: AgentEvent[] = [];
  await assert.rejects(async () => { for await (const event of f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" })) events.push(event); }, /result storage unavailable/);
  assert.equal(f.saved.length, 1);
  assert.equal(events.some(event => event.type === "turn_completed"), false);
  assert.equal(f.session.snapshot().currentTurnId, undefined); assert.equal(f.handle.inFlight, 0);
});

for (const boundary of ["session_started", "model_request_started", "turn_completed"]) test(`closing at ${boundary} releases Session and Handle`, async () => {
  const f = fixture(); const stream = f.handle.submit({ type: "text", text: "hello" }, { turnId: "first" });
  while (true) { const next = await stream.next(); assert.equal(next.done, false); if (!next.done && next.value.type === boundary) break; }
  await stream.return(undefined);
  assert.equal(f.session.snapshot().currentTurnId, undefined); assert.notEqual(f.session.snapshot().status, "running");
  assert.equal(f.handle.inFlight, 0);
  if (boundary !== "session_started") { assert.equal(f.closed(), 1); assert.equal(f.calls.filter(call => call === "SessionEnd").length, 1); }
});
