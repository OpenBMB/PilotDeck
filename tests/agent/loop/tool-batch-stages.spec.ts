import assert from "node:assert/strict";
import test from "node:test";
import { executeToolBatch } from "../../../src/agent/loop/tools/toolBatchStages.js";
import { ToolContextBuilder } from "../../../src/agent/tools/ToolContextBuilder.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

const config: AgentRuntimeConfig = {
  provider: "p", model: "m", cwd: "/workspace", permissionMode: "default",
  permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "default", canPrompt: false, bypassAvailable: false }),
};
const input = { turn: { sessionId: "s", turnId: "t", messages: [] } };
const identity = { sessionId: "s", turnId: "t", runId: "r", operationDeadline: "deadline" };
const calls = [{ id: "call", name: "read_file", input: {} }];
const now = () => new Date(0);

for (const stage of ["context", "execution"] as const) {
  for (const terminal of [false, true]) test(`${stage} failure preserves conversion versus terminal propagation (${terminal})`, async () => {
    const failure = Object.assign(new Error("failed"), terminal ? { code: "RESULT_UNKNOWN" } : {});
    let executed = false;
    const iterator = executeToolBatch({
      config, now,
      contextBuilder: { build: i => {
        if (stage === "context") throw failure;
        return new ToolContextBuilder(config, {}, now).build(i);
      } },
      tools: { executeToolsWithEventPump: async function* () { executed = true; throw failure; } },
    }, input, calls, { finishReason: "tool_call" }, identity);
    if (terminal) await assert.rejects(iterator.next(), e => e === failure);
    else {
      const result = await iterator.next();
      assert.equal(result.done, true);
      assert.ok(Array.isArray(result.value));
      assert.equal(result.value[0].type, "error");
      assert.equal(result.value[0].toolCallId, "call");
      assert.match(JSON.stringify(result.value), /failed/);
    }
    assert.equal(executed, stage === "execution");
  });
}

test("tool stage passes context, identity and truncation and propagates consumer closure", async () => {
  let closed = false;
  const iterator = executeToolBatch({ config, now, contextBuilder: new ToolContextBuilder(config, {}, now),
    tools: { executeToolsWithEventPump: async function* (received, context, execution) {
      assert.equal(received, calls); assert.equal(execution, identity); assert.equal(context.outputTruncated, true);
      try {
        yield { type: "tool_progress", sessionId: "s", turnId: "t", toolCallId: "call", toolName: "read_file", message: "partial", createdAt: "now" };
        return [];
      } finally { closed = true; }
    } },
  }, input, calls, { finishReason: "length" }, identity);
  assert.equal((await iterator.next()).done, false);
  await iterator.return([]);
  assert.equal(closed, true);
});
