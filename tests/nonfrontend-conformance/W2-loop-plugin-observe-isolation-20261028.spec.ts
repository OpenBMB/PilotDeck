import assert from "node:assert/strict";
import test from "node:test";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { LoopPlugin } from "../../src/agent/loop/plugins/protocol.js";

const input = { turn: { sessionId: "session", turnId: "turn", messages: [] } };

function runtime(definitions: LoopPlugin[]) {
  return new LoopPluginRuntime({
    now: () => new Date(0), services: {} as never, options: [],
    emitStatus: async () => assert.fail("Unexpected status"),
  }, definitions);
}

test("W2 bounded lifecycle observer isolates one failure and continues to the next owner", async () => {
  const calls: string[] = [];
  const runtimeInstance = runtime([
    { id: "failing-observer", apiVersion: 2, create: () => ({ observe() { calls.push("failing"); throw new Error("observer unavailable"); } }) },
    { id: "healthy-observer", apiVersion: 2, create: () => ({ observe() { calls.push("healthy"); } }) },
  ]);
  await runtimeInstance.initialize(input);
  await runtimeInstance.observe({ type: "message_end", sessionId: "session", turnId: "turn" } as never);
  assert.deepEqual(calls, ["failing", "healthy"]);
});
