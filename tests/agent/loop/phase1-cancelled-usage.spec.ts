import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { AgentTurnCapabilities } from "../../../src/agent/loop/AgentTurnCapabilities.js";
import type { LoopPlugin } from "../../../src/agent/loop/plugins/protocol.js";
import type { ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { CanonicalUsage } from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

const usage: CanonicalUsage = {
  inputTokens: 13, outputTokens: 5, totalTokens: 18,
  cacheReadTokens: 2, cacheWriteTokens: 3, nativeCost: 0.25,
};

for (const content of ["text", "thinking", "tool", "empty"] as const) {
  for (const throws of [false, true]) {
    test(`cancelled ${content} response retains reported usage (throws=${throws})`, async () => {
      const controller = new AbortController();
      const run = await runLoop(async function* () {
        yield { type: "usage", usage };
        if (content === "text") yield { type: "text_delta", text: "partial" };
        if (content === "thinking") yield { type: "thinking_delta", text: "partial thought" };
        if (content === "tool") yield { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } };
        controller.abort("cancel requested");
        if (throws) throw new Error("cancelled provider");
      }, controller);
      assert.equal(run.result.type, "aborted");
      assert.deepEqual(run.result.usage, usage);
      assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
      assert.equal(run.messages.some(message => message.role === "assistant"), content === "text");
    });
  }
}

for (const stage of ["afterModel", "afterInvocation", "requestConsumed", "beforeTools"] as const) {
  test(`cancellation at ${stage} aggregates the response once`, async () => {
    const controller = new AbortController();
    const plugin: LoopPlugin = {
      id: "cancel-stage", apiVersion: 2,
      create: () => ({ hooks: { [stage]: () => { controller.abort("cancel requested"); return {}; } } }),
    };
    const run = await runLoop(async function* () {
      yield { type: "usage", usage };
      yield { type: "text_delta", text: "partial" };
      if (stage === "beforeTools") yield { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } };
      yield { type: "message_end", finishReason: "stop" };
    }, controller, [plugin]);
    assert.equal(run.result.type, "aborted");
    assert.deepEqual(run.result.usage, usage);
  });
}

test("cancellation after a thrown response does not aggregate the response twice", async () => {
  const controller = new AbortController();
  const plugin: LoopPlugin = {
    id: "cancel-thrown", apiVersion: 2,
    create: () => ({ hooks: { requestConsumed: () => { controller.abort(); return {}; } } }),
  };
  const run = await runLoop(async function* () {
    yield { type: "usage", usage };
    yield { type: "text_delta", text: "partial" };
    throw new Error("provider disconnected");
  }, controller, [plugin]);
  assert.equal(run.result.type, "aborted");
  assert.deepEqual(run.result.usage, usage);
});

test("a retry preserves usage from both invocations before cancellation", async () => {
  const controller = new AbortController();
  let invocations = 0;
  const plugin: LoopPlugin = {
    id: "retry-once", apiVersion: 2,
    create: () => ({ hooks: { afterInvocation: () => invocations === 1 ? { decision: { type: "retry", reason: "test retry" } } : {} } }),
  };
  const run = await runLoop(async function* () {
    invocations++;
    yield { type: "usage", usage };
    if (invocations === 2) controller.abort();
    yield { type: "text_delta", text: "partial" };
    yield { type: "message_end", finishReason: "stop" };
  }, controller, [plugin]);
  assert.equal(run.result.type, "aborted");
  assert.equal(invocations, 2);
  assert.deepEqual(run.result.usage, {
    inputTokens: 26, outputTokens: 10, totalTokens: 36,
    cacheReadTokens: 4, cacheWriteTokens: 6, nativeCost: 0.5,
  });
});

test("settlement cancellation preserves response usage without fabricating missing fields", async () => {
  const controller = new AbortController();
  const run = await runLoop(async function* () {
    yield { type: "usage", usage: { outputTokens: 7 } };
  }, controller, [], async () => { controller.abort("cancel settlement"); throw new Error("cancelled"); });
  assert.equal(run.result.type, "aborted");
  assert.equal(run.result.usage.outputTokens, 7);
  assert.equal(run.result.usage.inputTokens, undefined);
  assert.equal(run.result.usage.nativeCost, undefined);
});

test("cancellation with no reported usage keeps usage unknown", async () => {
  const controller = new AbortController();
  const run = await runLoop(async function* () { controller.abort("cancel requested"); }, controller);
  assert.equal(run.result.type, "aborted");
  assert.deepEqual(run.result.usage, {});
});

test("cancelled Loop consumes explicit usage snapshots per attempt without double counting", async () => {
  const controller = new AbortController();
  const run = await runLoop(async function* ({ context }) {
    yield {
      type: "usage" as const,
      usageMode: "snapshot" as const,
      attemptId: "attempt-a",
      usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 },
    };
    controller.abort("cancel after reported snapshot");
    if (context.abortSignal?.aborted) return;
    yield {
      type: "usage" as const,
      usageMode: "snapshot" as const,
      attemptId: "attempt-a",
      usage: { inputTokens: 10, outputTokens: 3, totalTokens: 13 },
    };
    yield {
      type: "usage" as const,
      usageMode: "snapshot" as const,
      attemptId: "attempt-b",
      usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5 },
    };
  }, controller);

  assert.equal(run.result.type, "aborted");
  assert.equal(run.result.usage.inputTokens, 10);
  assert.equal(run.result.usage.outputTokens, 2);
  assert.equal(run.result.usage.totalTokens, 12);
  assert.equal(run.result.usage.cacheReadTokens, undefined);
  assert.equal(run.result.usage.cacheWriteTokens, undefined);
  assert.equal(run.result.usage.nativeCost, undefined);
});

test("explicit usage snapshots replace within an attempt and aggregate across attempts before cancellation", async () => {
  const controller = new AbortController();
  const run = await runLoop(async function* () {
    yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-a",
      usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 } };
    yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-a",
      usage: { inputTokens: 10, outputTokens: 3, totalTokens: 13 } };
    yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-b",
      usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5 } };
    controller.abort("cancel after complete snapshots");
  }, controller);

  assert.equal(run.result.type, "aborted");
  assert.equal(run.result.usage.inputTokens, 14);
  assert.equal(run.result.usage.outputTokens, 4);
  assert.equal(run.result.usage.totalTokens, 18);
  assert.equal(run.result.usage.cacheReadTokens, undefined);
  assert.equal(run.result.usage.cacheWriteTokens, undefined);
  assert.equal(run.result.usage.nativeCost, undefined);
});

test("cancellation during tool execution retains the preceding model usage", async () => {
  const controller = new AbortController();
  let executions = 0;
  const run = await runLoop(async function* () {
    yield { type: "usage", usage };
    yield { type: "tool_call_end", toolCall: { id: "call", name: "read_file", input: {} } };
    yield { type: "message_end", finishReason: "tool_call" };
  }, controller, [], undefined, async calls => {
    executions++;
    controller.abort();
    return calls.map(call => ({ type: "success", toolCallId: call.id, toolName: call.name,
      content: [{ type: "text", text: "completed" }], startedAt: "now", completedAt: "now" }));
  });
  assert.equal(executions, 1);
  assert.equal(run.result.type, "aborted");
  assert.deepEqual(run.result.usage, usage);
  assert.equal(run.events.filter(event => event.type === "turn_completed").length, 1);
});

async function runLoop(
  stream: ModelInvokerPort["stream"], controller: AbortController,
  plugins: readonly LoopPlugin[] = [], settleInvocation?: ModelInvokerPort["settleInvocation"],
  executeAll: AgentTurnCapabilities["toolExecution"]["executeAll"] = async () => { throw new Error("tools must not execute"); },
) {
  const config: AgentRuntimeConfig = {
    provider: "p", model: "m", cwd: "/workspace", permissionMode: "bypassPermissions",
    agentLoop: { plugins: plugins.map(plugin => ({ id: plugin.id })) },
    permissionContext: createDefaultPermissionContext({
      cwd: "/workspace", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true,
    }),
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: {
      model: {
        prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
        stream, settleInvocation,
      },
      toolExecution: { list: () => [], executeAll },
    },
    context: {
      prepareForModel: async request => ({
        messages: request.messages, tools: request.tools, systemPromptParts: [], diagnostics: [], boundaries: [],
      }),
    },
  }), plugins);
  const input: AgentLoopInput = {
    turn: { sessionId: "usage-session", turnId: "usage-turn", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] },
    execution: { abortSignal: controller.signal },
  };
  const events: AgentEvent[] = [];
  const iterator = loop.run(input);
  while (true) {
    const next = await iterator.next();
    if (next.done) return { ...next.value, events };
    events.push(next.value);
  }
}
