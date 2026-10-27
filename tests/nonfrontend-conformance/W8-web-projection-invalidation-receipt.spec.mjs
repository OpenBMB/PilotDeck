import assert from "node:assert/strict";
import test from "node:test";

import { GatewayAgentEventProjector } from "../../src/gateway/client/GatewayAgentEventProjector.ts";

function toolResultEvent() {
  return {
    type: "tool_result",
    sessionId: "w8-session",
    turnId: "w8-turn",
    result: {
      type: "success",
      toolCallId: "w8-tool",
      toolName: "w8-read",
      content: [{ type: "text", text: "authoritative tool result" }],
      startedAt: "2026-10-25T00:00:00.000Z",
      completedAt: "2026-10-25T00:00:01.000Z",
    },
  };
}

test("W8 projection invalidation stops advisory writes without reverse-submitting facts", async () => {
  const persisted = [];
  const artifacts = {
    persist(input) {
      persisted.push(input);
      return "/w8/session/tool-result.txt";
    },
    drain: async () => {},
  };
  const projector = new GatewayAgentEventProjector({ toolResultArtifacts: artifacts });
  const source = toolResultEvent();
  const before = structuredClone(source);

  const live = projector.project({ event: source, runId: "w8-run" });
  assert.equal(persisted.length, 1);
  assert.deepEqual(source, before, "projection must not mutate the canonical Agent event");
  assert.equal(live[0].type, "tool_call_finished");
  assert.equal(live[0].resultPath, "/w8/session/tool-result.txt");

  await projector.close();
  const afterClose = projector.project({ event: source, runId: "w8-run" });
  assert.equal(persisted.length, 1, "closed projection must not write a replacement artifact");
  assert.equal(afterClose[0].type, "tool_call_finished");
  assert.equal(afterClose[0].resultPath, undefined, "invalidated advisory state is not projected as a live reference");
  assert.deepEqual(source, before, "projection never writes back to the source event");
});
