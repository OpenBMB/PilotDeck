import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";

test("D: a synchronous dispose-start failure cannot skip cancellation and resource disposal", async () => {
  const calls: string[] = [];
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run() { throw new Error("loop must not run"); },
  };
  const session = new AgentSession({ sessionId: "s", turnRunner: new TurnRunner(loop, new InMemoryTranscriptWriter()) });
  const failure = new Error("descendant teardown failed");
  const handle = new AgentHandle(session, {
    onDisposeStart: () => { calls.push("first"); throw failure; },
    onDispose: () => { calls.push("resources"); },
  });
  handle.addDisposeStartListener(() => { calls.push("second"); });
  await assert.rejects(handle.dispose(), error => error instanceof AggregateError && error.errors.includes(failure));
  assert.deepEqual(calls, ["first", "second", "resources"]);
  assert.equal(handle.state, "dispose_failed");
  assert.equal(handle.inFlight, 0);
});
