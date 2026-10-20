import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";

test("D: consumer close retains the Handle until yielding Loop cleanup drains", async () => {
  let releaseCleanup!: () => void;
  const cleanupGate = new Promise<void>(resolve => { releaseCleanup = resolve; });
  let enteredCleanup!: () => void;
  const cleanupStarted = new Promise<void>(resolve => { enteredCleanup = resolve; });
  let cleaned = false;
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    async *run(input) {
      try {
        yield { type: "model_request_started", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          provider: "test", model: "test" };
        throw new Error("the consumer must close before another Loop step");
      } finally {
        enteredCleanup();
        yield { type: "user_prompt_submitted", sessionId: input.turn.sessionId, turnId: input.turn.turnId, prompt: "cleanup" };
        await cleanupGate;
        cleaned = true;
      }
    },
  };
  const writer = new InMemoryTranscriptWriter();
  const runner = new TurnRunner(loop, writer, undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  const handle = new AgentHandle(new AgentSession({ sessionId: "s", turnRunner: runner }));
  const stream = handle.submit({ type: "text", text: "hello" }, { turnId: "t" });
  while (true) {
    const next = await stream.next();
    assert.equal(next.done, false);
    if (!next.done && next.value.type === "model_request_started") break;
  }
  let returned = false;
  const closing = stream.return(undefined).then(() => { returned = true; });
  await cleanupStarted;
  await new Promise<void>(resolve => setImmediate(resolve));
  try {
    assert.equal(returned, false, "close must await the cleanup continuation");
    assert.equal(handle.inFlight, 1);
    assert.equal(cleaned, false);
  } finally {
    releaseCleanup();
    await closing;
  }
  assert.equal(cleaned, true);
  assert.equal(handle.inFlight, 0);
  assert.equal(writer.entries.some(entry => entry.type === "turn_result"), false);
});
