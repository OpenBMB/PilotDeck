import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";

for (const code of ["AGENT_LOOP_RESULT_UNKNOWN", "RESULT_UNKNOWN"]) {
  test(`D: unknown accepted-input save preserves ${code} without finalizing`, async () => {
    const unknown = Object.assign(new Error("accepted input durability uncertain"), { code });
    const writer = new InMemoryTranscriptWriter();
    writer.recordAcceptedInput = () => { throw unknown; };
    let loopCalls = 0;
    const loop: AgentLoopRunner = {
      snapshotFileState: () => ({}),
      async *run() {
        loopCalls++;
        throw new Error("unknown input must not reach the loop");
      },
    };
    const runner = new TurnRunner(loop, writer, undefined, undefined, undefined,
      { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
    const handle = new AgentHandle(new AgentSession({ sessionId: "s", turnRunner: runner }));
    const events: AgentEvent[] = [];
    await assert.rejects(async () => {
      for await (const event of handle.submit({ type: "text", text: "input" }, { turnId: "t" })) {
        events.push(event);
      }
    }, error => {
      assert.equal((error as { code?: string }).code, "AGENT_LOOP_RESULT_UNKNOWN");
      assert.equal((error as Error).cause, unknown);
      return true;
    });
    assert.equal(loopCalls, 0);
    assert.equal(events.some(event => event.type === "turn_completed"), false);
    assert.equal(writer.entries.some(entry => entry.type === "turn_result"), false);
    assert.equal(handle.inFlight, 0);
    assert.equal(handle.snapshot().currentTurnId, undefined);
  });
}
