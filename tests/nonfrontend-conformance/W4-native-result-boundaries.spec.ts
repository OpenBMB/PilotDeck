import assert from "node:assert/strict";
import test from "node:test";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import { isAgentLoopResultUnknownError } from "../../src/agent/modules/transport/operationLedger.js";

for (const result of [
  { type: "future_result" },
  { type: "error", error: { code: "tool_execution_failed", message: "unknown outcome", outcome: "future_outcome" } },
]) {
  test(`native tool boundary rejects ${result.type === "error" ? "unknown error outcome" : "unknown result discriminator"} before observers and completion`, async () => {
    let effects = 0, observed = 0, completed = 0;
    const original = { ...result, toolCallId: "call", toolName: "fixture", content: [], startedAt: "now", completedAt: "now" };
    const tools = new ToolExecution({ executeAll: async () => { effects++; return [original] as never; } }, () => new Date(), undefined,
      { onToolResults: () => { observed++; } });
    const iterator = tools.executeToolsWithEventPump([{ id: "call", name: "fixture", input: {} }], {} as never,
      { sessionId: "s", turnId: "t", runId: "r" }, () => { completed++; });
    await assert.rejects(iterator.next(), isAgentLoopResultUnknownError);
    assert.equal(effects, 1);
    assert.equal(observed, 0);
    assert.equal(completed, 0);
    assert.deepEqual(original, { ...result, toolCallId: "call", toolName: "fixture", content: [], startedAt: "now", completedAt: "now" });
  });
}
