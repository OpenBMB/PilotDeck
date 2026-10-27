import assert from "node:assert/strict";
import test from "node:test";
import { GatewayAgentEventProjector } from "../../src/gateway/client/GatewayAgentEventProjector.js";
import { PILOTDECK_TOOL_ERROR_CODES } from "../../src/tool/protocol/errors.js";

const result = () => ({ type: "success", toolCallId: "original-call", toolName: "original-tool",
  content: [{ type: "text", text: "original value" }], startedAt: "start", completedAt: "end" });

for (const eventType of ["tool_result", "subagent_tool_result"]) {
  test(`Gateway ${eventType} rejects malformed original tool payload before artifact projection`, () => {
    let persisted = 0;
    const projector = new GatewayAgentEventProjector({ toolResultArtifacts: { persist() { persisted++; return "unused"; } } });
    for (const invalid of [
      { ...result(), type: "future-success" },
      { ...result(), type: "error", error: { code: "future-error", message: "bad" } },
      { ...result(), content: [{ type: "image", mimeType: "image/png", data: "AA==", detail: "future" }] },
      { ...result(), metadata: { returnedBytes: -1 } },
      { ...result(), supplementalMessages: [{ role: "assistant", content: [] }] },
    ]) {
      assert.throws(() => projector.project({ runId: "original-run", event: {
        type: eventType, sessionId: "session", turnId: "turn", subagentId: "child", subagentType: "worker", result: invalid,
      } as never }), /Invalid tool result payload/);
    }
    assert.equal(persisted, 0);
  });
}

test("Gateway preserves original tool error vocabulary and unknown outcome without effect replay", () => {
  let persisted = 0;
  const projector = new GatewayAgentEventProjector({ toolResultArtifacts: { persist() { persisted++; return "original-preview"; } } });
  for (const code of PILOTDECK_TOOL_ERROR_CODES) {
    const events = projector.project({ runId: "original-run", event: { type: "tool_result", sessionId: "session", turnId: "turn",
      result: { ...result(), type: "error", error: { code, message: "original error", ...(code === "result_unknown" ? { outcome: "result_unknown" } : {}) } },
    } as never });
    const finished = events.find(event => event.type === "tool_call_finished");
    assert.equal(finished?.type, "tool_call_finished");
    if (finished?.type === "tool_call_finished") {
      assert.equal(finished.ok, false); assert.equal(finished.errorCode, code); assert.equal(finished.toolCallId, "original-call");
    }
  }
  assert.equal(persisted, PILOTDECK_TOOL_ERROR_CODES.length);
});
