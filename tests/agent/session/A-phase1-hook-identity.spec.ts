import assert from "node:assert/strict";
import test from "node:test";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { LifecycleRuntime } from "../../../src/lifecycle/index.js";
import type { LifecycleDispatchInput } from "../../../src/lifecycle/index.js";
import type { AgentSubmitOptions } from "../../../src/agent/protocol/input.js";

function fixture(failStart = false) {
  const calls: LifecycleDispatchInput[] = [];
  class Hooks extends LifecycleRuntime {
    override async dispatch(input: LifecycleDispatchInput) {
      calls.push(input);
      if (failStart && input.event === "SessionStart") throw new Error("start failed");
      return { effects: [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
    }
  }
  const hooks = new Hooks();
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run(input) { return { messages: input.turn.messages, result: {
      type: "success", stopReason: "completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
      usage: {}, permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
    } }; },
  };
  const runner = new TurnRunner(loop, new InMemoryTranscriptWriter(), undefined, undefined, hooks,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  const session = new AgentSession({ sessionId: "original-session", lifecycle: hooks, turnRunner: runner });
  return { calls, async submit(options: AgentSubmitOptions) {
    for await (const _event of session.submit({ type: "text", text: "task" }, options)) { /* drain */ }
  } };
}

test("all four host hooks retain each submit's original parent identity and order", async () => {
  const f = fixture();
  for (const turnId of ["first", "second"]) {
    const execution = { runId: `run-${turnId}`, operationId: `operation-${turnId}`, idempotencyKey: `key-${turnId}` };
    await f.submit({ turnId, execution });
    const calls = f.calls.splice(0);
    assert.deepEqual(calls.map(call => call.event), ["SessionStart", "Setup", "UserPromptSubmit", "SessionEnd"]);
    for (const call of calls) assert.deepEqual(call.execution, { sessionId: "original-session", turnId, ...execution });
    assert.deepEqual(calls[0].payload, { source: "startup" });
    assert.deepEqual(calls[1].payload, {});
    assert.deepEqual(calls[3].payload, { reason: "prompt_input_exit" });
  }
});

test("missing either real run or operation omits the whole hook envelope", async () => {
  for (const execution of [undefined, { runId: "run" }, { operationId: "operation" }]) {
    const f = fixture();
    await f.submit({ turnId: "turn", execution } as AgentSubmitOptions);
    assert.equal(f.calls.length, 4);
    for (const call of f.calls) assert.equal(Object.hasOwn(call, "execution"), false);
  }
});

test("start failure retains the same submit identity for its single SessionEnd", async () => {
  const f = fixture(true);
  await f.submit({ turnId: "failed-turn", execution: { runId: "run", operationId: "operation" } });
  assert.deepEqual(f.calls.map(call => call.event), ["SessionStart", "SessionEnd"]);
  assert.deepEqual(f.calls[1].execution, f.calls[0].execution);
});
