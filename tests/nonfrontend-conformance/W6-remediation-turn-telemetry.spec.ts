import assert from "node:assert/strict";
import test from "node:test";
import { GatewayAgentEventTelemetryObserver } from "../../src/gateway/client/GatewayAgentEventTelemetryObserver.js";

test("turn telemetry preserves original error, aborted and max-turn outcomes instead of reporting success", () => {
  const stages: any[] = [];
  const observer = new GatewayAgentEventTelemetryObserver({ telemetry: { trackFeatureLoopStage(input: any) { stages.push(input); } } as never });
  for (const type of ["success", "error", "aborted", "max_turns"] as const) {
    observer.observe({ type: "turn_completed", sessionId: "session", turnId: type, result: {
      type, sessionId: "session", turnId: type, stopReason: type === "success" ? "completed" : type === "error" ? "model_error"
        : type === "aborted" ? "aborted_tools" : "max_turns", usage: {}, turns: 1, permissionDenials: [], startedAt: "start", completedAt: "end",
    } }, { sessionId: "session", runId: type, ownerModule: "session", executionKind: "user_session" });
  }
  assert.deepEqual(stages.map(stage => stage.outcome), ["success", "failed", "aborted", "failed"]);
  assert.deepEqual(stages.map(stage => stage.metadata.runId), ["success", "error", "aborted", "max_turns"]);
  assert.deepEqual(stages.map(stage => stage.metadata.resultType), ["success", "error", "aborted", "max_turns"]);
});
