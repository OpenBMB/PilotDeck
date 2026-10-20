import assert from "node:assert/strict";
import test from "node:test";
import { ToolContextBuilder } from "../../../src/agent/tools/ToolContextBuilder.js";
import { ToolExecution } from "../../../src/agent/loop/tools/toolExecution.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { AgentEventPump } from "../../../src/agent/stream/eventPump.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { createTestAgentLoop } from "../../helpers/agentLoopFixture.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

const config: AgentRuntimeConfig = {
  provider: "p", model: "m", cwd: "/workspace", permissionMode: "default",
  permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "default", canPrompt: false, bypassAvailable: false }),
};
const progress: AgentEvent = { type: "tool_progress", sessionId: "s", turnId: "t", toolCallId: "call", toolName: "read_file", message: "done", createdAt: "now" };

test("tool execution drains final events before observer and preserves execution cancellation", async () => {
  const controller = new AbortController();
  const order: string[] = [];
  const buffer: AgentEvent[] = [];
  const input = { turn: { sessionId: "s", turnId: "t", messages: [] }, execution: { abortSignal: controller.signal } };
  const execution = new ToolExecution({
    executeAll: async (_calls, _context, identity) => {
      assert.equal(identity.abortSignal, controller.signal);
      assert.equal(identity.runId, "run");
      buffer.push(progress);
      return [];
    }
  }, () => new Date(0), { drain: () => buffer.splice(0) }, { onToolResults: () => { order.push("observer"); } });
  for await (const event of execution.executeToolsWithEventPump([], new ToolContextBuilder(config, {}, () => new Date(0)).build(input), { sessionId: "s", turnId: "t", runId: "run", abortSignal: controller.signal })) {
    assert.equal(event, progress);
    order.push("event");
  }
  assert.deepEqual(order, ["event", "observer"]);
});

test("failed async operations drain their tail events before propagating the failure", async () => {
  const buffer: AgentEvent[] = [];
  const pump = new AgentEventPump({ drain: () => buffer.splice(0) });
  const failure = new Error("compaction failed");
  const operation = Promise.resolve().then(() => { buffer.push(progress); throw failure; });
  const iterator = pump.awaitCompactionWithEvents(operation);
  assert.deepEqual(await iterator.next(), { done: false, value: progress });
  await assert.rejects(iterator.next(), error => error === failure);
});

test("consumer return closes the active model iterator", async () => {
  let closed = false;
  const loop = createTestAgentLoop(config, {
    router: {
      decide: async () => ({ provider: "p", model: "m", scenarioType: "default", isSubagent: false, orchestrating: false, resolvedFrom: "explicit", mutations: {} }),
      execute: async function* () {
        try {
          yield { type: "message_start" as const, role: "assistant" as const };
          yield { type: "text_delta" as const, text: "partial" };
          yield { type: "message_end" as const, finishReason: "stop" };
        } finally { closed = true; }
      },
      stream: async function* () { },
    },
    tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } },
  });
  const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] } });
  let sawPartial = false;
  for await (const event of iterator) {
    if (event.type === "model_event" && event.event.type === "text_delta") {
      assert.equal(closed, false);
      sawPartial = true;
      break;
    }
  }
  assert.equal(sawPartial, true);
  assert.equal(closed, true);
});

for (const source of ["execution", "observer"] as const) test(`tool ${source} failure retains its boundary after tail events`, async () => {
  const failure = new Error(source);
  const buffer: AgentEvent[] = [];
  const order: string[] = [];
  const execution = new ToolExecution({ executeAll: async () => {
    buffer.push(progress);
    if (source === "execution") throw failure;
    return [];
  } }, () => new Date(0), { drain: () => buffer.splice(0) }, { onToolResults: () => {
    order.push("observer"); throw failure;
  } });
  const ctx = new ToolContextBuilder(config, {}, () => new Date(0)).build({ turn: { sessionId: "s", turnId: "t", messages: [] } });
  const iterator = execution.executeToolsWithEventPump([], ctx, { sessionId: "s", turnId: "t", runId: "r" });
  assert.equal((await iterator.next()).value, progress);
  if (source === "execution") {
    await assert.rejects(iterator.next(), error => error === failure);
  } else {
    const records: RuntimeRecord[] = [];
    const observation = new RuntimeObservation({}, { emit: record => { records.push(record); } });
    assert.deepEqual(await observation.run(() => iterator.next()), { done: true, value: [] });
    assert.equal(records.filter(record => record.name === "tool.result-observer.failed").length, 1);
    assert.equal(records.find(record => record.name === "tool.result-observer.failed")?.data.error, "observer");
  }
  assert.deepEqual(order, source === "execution" ? [] : ["observer"]);
});

test("tool execution accepts no optional channels and preserves batch control fields", async () => {
  const identity = { sessionId: "s", turnId: "t", runId: "r", operationDeadline: "deadline", abortSignal: new AbortController().signal };
  const ctx = new ToolContextBuilder(config, {}, () => new Date(0)).build({ turn: { sessionId: "s", turnId: "t", messages: [] } });
  const execution = new ToolExecution({ executeAll: async (calls, context, received) => {
    assert.deepEqual(calls, []); assert.equal(context, ctx); assert.deepEqual(received, identity);
    return [];
  } }, () => new Date(0));
  assert.deepEqual(await execution.executeToolsWithEventPump([], ctx, identity).next(), { done: true, value: [] });
});

test("closing the tool event iterator does not invoke the result observer", async () => {
  const buffer: AgentEvent[] = [progress];
  let observed = false;
  const execution = new ToolExecution({ executeAll: async () => [] }, () => new Date(0), { drain: () => buffer.splice(0) }, { onToolResults: () => { observed = true; } });
  const ctx = new ToolContextBuilder(config, {}, () => new Date(0)).build({ turn: { sessionId: "s", turnId: "t", messages: [] } });
  const iterator = execution.executeToolsWithEventPump([], ctx, { sessionId: "s", turnId: "t", runId: "r" });
  assert.equal((await iterator.next()).value, progress);
  await iterator.return([]);
  assert.equal(observed, false);
});
