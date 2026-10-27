import assert from "node:assert/strict";
import test from "node:test";
import { executeToolBatch } from "../../../src/agent/loop/tools/toolBatchStages.js";
import { ToolContextBuilder } from "../../../src/agent/tools/ToolContextBuilder.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { ToolExecution } from "../../../src/agent/loop/tools/toolExecution.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";
import { AgentEventPump } from "../../../src/agent/stream/eventPump.js";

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

test("a failed result observer cannot replace an executed tool's real outcome", async () => {
  const result: PilotDeckToolResult = { type: "success", toolCallId: "call", toolName: "read_file",
    content: [{ type: "text", text: "actual output" }], startedAt: "now", completedAt: "now" };
  let executions = 0;
  const tools = new ToolExecution({ executeAll: async () => { executions++; return [result]; } }, now, undefined, {
    onToolResults: async () => { throw new Error("projection refresh unavailable"); },
  });
  const iterator = executeToolBatch({ config, now, contextBuilder: new ToolContextBuilder(config, {}, now), tools },
    input, calls, { finishReason: "tool_call" }, identity);
  const completed = await iterator.next();
  assert.equal(completed.done, true);
  assert.deepEqual(completed.value, [result]);
  assert.equal(executions, 1);
});

test("a result observer cannot mutate the execution result through its readonly view", async () => {
  const result: PilotDeckToolResult = { type: "success", toolCallId: "call", toolName: "read_file",
    content: [{ type: "text", text: "actual output" }], startedAt: "now", completedAt: "now" };
  const tools = new ToolExecution({ executeAll: async () => [result] }, now, undefined, {
    onToolResults: ({ results }) => {
      const observed = results[0];
      if (observed.type === "success") observed.content.length = 0;
    },
  });
  const iterator = tools.executeToolsWithEventPump(calls, new ToolContextBuilder(config, {}, now).build(input), identity);
  assert.deepEqual(await iterator.next(), { done: true, value: [result] });
  assert.deepEqual(result.content, [{ type: "text", text: "actual output" }]);
});

test("closing tool progress waits for the already started execution to drain", async () => {
  let release!: () => void;
  const pending = new Promise<PilotDeckToolResult[]>(resolve => { release = () => resolve([{
    type: "success", toolCallId: "call", toolName: "read_file", content: [], startedAt: "now", completedAt: "now",
  }]); });
  let emitted = false;
  const tools = new ToolExecution({ executeAll: () => pending }, now, { drain: () => {
    if (emitted) return [];
    emitted = true;
    return [{ type: "tool_progress", sessionId: "s", turnId: "t", toolCallId: "call", toolName: "read_file", message: "running", createdAt: "now" }];
  } });
  const iterator = tools.executeToolsWithEventPump(calls, new ToolContextBuilder(config, {}, now).build(input), identity);
  assert.equal((await iterator.next()).done, false);
  let closed = false;
  const closing = iterator.return([]).then(() => { closed = true; });
  await new Promise(resolve => setImmediate(resolve));
  try { assert.equal(closed, false); }
  finally { release(); await closing; }
  assert.equal(closed, true);
});

test("closing compaction progress waits for its started operation to drain", async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let emitted = false;
  const pump = new AgentEventPump({ drain: () => {
    if (emitted) return [];
    emitted = true;
    return [{ type: "tool_progress", sessionId: "s", turnId: "t", toolCallId: "summary", toolName: "summary", message: "running", createdAt: "now" }];
  } });
  const iterator = pump.awaitCompactionWithEvents(pending);
  assert.equal((await iterator.next()).done, false);
  let closed = false;
  const closing = iterator.return().then(() => { closed = true; });
  await new Promise(resolve => setImmediate(resolve));
  try { assert.equal(closed, false); }
  finally { release(); await closing; }
  assert.equal(closed, true);
});
