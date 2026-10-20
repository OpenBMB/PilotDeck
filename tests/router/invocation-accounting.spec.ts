import assert from "node:assert/strict";
import test from "node:test";
import { createRouterRuntime } from "../../src/router/index.js";
import type { RouterConfig } from "../../src/router/config/schema.js";
import type { CanonicalModelEvent, ModelRuntime, CanonicalModelRequest } from "../../src/model/index.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";

const request: CanonicalModelRequest = { provider: "primary", model: "model", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
function fixture(stream: ModelRuntime["stream"], changes: Partial<RouterConfig> = {}) {
  const records: RouterStatsRecord[] = [];
  const model: ModelRuntime = {
    stream, async complete() { throw new Error("unused"); },
    getCapabilities: () => ({ supportsToolUse: true, supportsStreaming: true, supportsParallelToolCalls: false,
      supportsThinking: false, supportsJsonSchema: false, supportsSystemPrompt: true, supportsPromptCache: false,
      maxContextTokens: 8192, maxOutputTokens: 1024 }),
    getMultimodal: () => ({ input: ["text"] }), getProviderProtocol: () => "openai", getProviderBaseUrl: () => "https://example.invalid",
  };
  const config: RouterConfig = {
    enabled: true, scenarios: { default: { id: "primary/model", provider: "primary", model: "model" } },
    fallback: { default: [{ id: "backup/model", provider: "backup", model: "model" }], maxFallbacks: 1 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: false }, ...changes,
  };
  const router = createRouterRuntime(config, { modelRuntime: model, usageObserver: {
    stats: new TokenStatsCollector({ enabled: false }), getSessionUsage: () => undefined, observeSessionUsage() {},
    observeRequest(record) { records.push(record); }, async dispose() {},
  } });
  const port = createRouterModelInvokerPort(router);
  return { router, port, records };
}
const failure: CanonicalModelEvent = { type: "error", error: { provider: "primary", protocol: "openai", code: "server_error", message: "retry", retryable: true } };

test("unknown failure preserves original charges without sending a fallback", async () => {
  const calls: string[] = [];
  const { router, port, records } = fixture(async function* (req) {
    calls.push(req.provider);
    yield { type: "usage", usage: { inputTokens: 10, nativeCost: req.provider === "primary" ? 0.2 : 0.3 } };
    if (req.provider === "primary") { yield failure; return; }
    yield { type: "text_delta", text: "done" };
    yield { type: "message_end", finishReason: "stop" };
  });
  try {
    const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "call" };
    const prepared = await port.prepare({ request, context });
    const events = [];
    for await (const event of port.stream({ prepared, context })) events.push(event);
    const accounting = (await port.settleInvocation!({ prepared, context }))!;
    assert.deepEqual(calls, ["primary"]);
    assert.equal(accounting.coverage, "single_attempt_estimate");
    assert.equal(accounting.knownCostUsd, 0.2);
    assert.deepEqual(accounting.attempts.map(a => [a.provider, a.status, a.costUsd]), [["primary", "failed", 0.2]]);
    assert.equal(new Set(accounting.attempts.map(a => a.attemptId)).size, 1);
    assert.equal(events.find(e => e.type === "error")?.error.code, "RESULT_UNKNOWN");
    assert.deepEqual(events.filter(e => e.type === "usage").map(e => e.usage.nativeCost), [0.2]);
    assert.equal(records.length, 1);
    assert.equal(records.reduce((n, r) => n + r.usage.nativeCost!, 0), accounting.knownCostUsd);
    assert.deepEqual(await port.settleInvocation!({ prepared, context }), accounting);
  } finally { await router.shutdown(); }
});

for (const kind of ["transient", "zero"] as const) {
  test(`${kind} does not resend merely because usage is zero`, async () => {
    let calls = 0;
    const { router, port, records } = fixture(async function* () {
      calls++;
      yield { type: "usage", usage: calls === 1 ? { inputTokens: 0, outputTokens: 0, nativeCost: 0 } : { inputTokens: 2, nativeCost: 0.02 } };
      if (calls === 1 && kind === "transient") yield failure;
      else if (calls > 1) yield { type: "text_delta", text: "done" };
      yield { type: "message_end", finishReason: "stop" };
    }, {
      fallback: { default: [], maxFallbacks: 0 },
      transientRetry: { enabled: kind === "transient", maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0 },
      zeroUsageRetry: { enabled: kind === "zero", maxAttempts: 2 },
    });
    try {
      const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: kind };
      const prepared = await port.prepare({ request, context });
      for await (const _ of port.stream({ prepared, context })) { /* consume */ }
      const bill = (await port.settleInvocation!({ prepared, context }))!;
      assert.equal(calls, 1);
      assert.equal(records.length, 1);
      assert.equal(bill.knownCostUsd, 0);
      assert.equal(bill.attempts[0]?.usageSource, "provider");
      assert.equal(bill.attempts[0]?.costUsd, 0);
      assert.equal(bill.attempts[0]?.usage?.inputTokens, 0);
    } finally { await router.shutdown(); }
  });
}

test("cancelled router streams settle observed usage even when the consumer closes early", async () => {
  const controller = new AbortController();
  const { router, port, records } = fixture(async function* () {
    yield { type: "text_delta", text: "partial" };
    yield { type: "usage", usage: { nativeCost: 0.04 } };
    yield { type: "message_end", finishReason: "stop" };
  });
  try {
    const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "cancel", abortSignal: controller.signal };
    const prepared = await port.prepare({ request, context });
    for await (const event of port.stream({ prepared, context })) {
      if (event.type === "usage") { controller.abort(); break; }
    }
    const bill = (await port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.knownCostUsd, 0.04);
    assert.equal(bill.attempts[0]?.status, "cancelled");
    assert.equal(records.length, 1);
  } finally { await router.shutdown(); }
});

test("unknown failure retains configured price and does not execute another model", async () => {
  const { router, port, records } = fixture(async function* () {
    yield { type: "usage", usage: { inputTokens: 1_000_000, outputTokens: 0 } };
    yield failure;
  }, { stats: { enabled: false, modelPricing: { "primary/model": { input: 2 }, "backup/model": { input: 3 } } } });
  try {
    const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "fail" };
    const prepared = await port.prepare({ request, context });
    for await (const _ of port.stream({ prepared, context })) { /* consume */ }
    const bill = (await port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.knownCostUsd, 2);
    assert.deepEqual(bill.attempts.map(a => [a.status, a.costSource, a.costUsd]), [["failed", "configured_price", 2]]);
    assert.equal(records.length, 1);
  } finally { await router.shutdown(); }
});

test("AgentLoop finishes fallback but blocks tools and further recovery after aggregate budget is reached", async () => {
  const { KernelTestLoop } = await import("../helpers/agentLoopFixture.js");
  const { ToolRegistry } = await import("../../src/tool/registry/ToolRegistry.js");
  const { createDefaultPermissionContext } = await import("../../src/permission/index.js");
  let attempts = 0, tools = 0;
  const { router } = fixture(async function* (req) {
    attempts++;
    if (req.provider === "primary") {
      yield { type: "error", error: { provider: "primary", protocol: "openai", code: "model_not_found", status: 404,
        message: "requested model does not exist", retryable: false } };
      return;
    }
    yield { type: "tool_call_start", id: "tool-1", name: "write_file" };
    yield { type: "tool_call_end", toolCall: { id: "tool-1", name: "write_file", input: { file_path: "blocked", content: "no" } } };
    yield { type: "usage", usage: { inputTokens: 3, nativeCost: 0.3 } };
    yield { type: "message_end", finishReason: "tool_call" };
  });
  try {
    const loop = new KernelTestLoop({ provider: "primary", model: "model", cwd: "/tmp", permissionMode: "bypassPermissions",
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }) }, {
      lifecycle: { dispatch: async (input: any) => ({ effects: input.event === "PostModelInvocation" ? [{ type: "block", reason: "caller limit" }] : [], messages: [], events: [], blockingErrors: [], nonBlockingErrors: [] }) } as any,
      router, tools: { registry: new ToolRegistry(), scheduler: { async executeAll() { tools++; return []; } } },
      context: {
        prepareForModel: async input => ({ messages: input.messages, systemPromptParts: [], tools: input.tools, diagnostics: [], boundaries: [] }),
        applyToolResults: async input => ({ messages: input.messages, diagnostics: [] }),
        captureTurn: async () => undefined,
      },
    });
    const events = [];
    for await (const event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: request.messages } })) events.push(event);
    assert.equal(attempts, 2);
    assert.equal(tools, 0);
    const completed = events.find(e => e.type === "turn_completed");
    assert.equal(completed?.result.stopReason, "tool_error");
    assert.equal(completed?.result.usage.inputTokens, 3);
  } finally { await router.shutdown(); }
});

test("cancellation retains observed charges and wins over a reached budget", async () => {
  const { KernelTestLoop } = await import("../helpers/agentLoopFixture.js");
  const { ToolRegistry } = await import("../../src/tool/registry/ToolRegistry.js");
  const { createDefaultPermissionContext } = await import("../../src/permission/index.js");
  const controller = new AbortController();
  const { router } = fixture(async function* () {
    yield { type: "text_delta", text: "partial answer" };
    yield { type: "usage", usage: { inputTokens: 3, nativeCost: 0.2 } };
    controller.abort();
    yield { type: "message_end", finishReason: "stop" };
  });
  try {
    const loop = new KernelTestLoop({ provider: "primary", model: "model", cwd: "/tmp", permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default", canPrompt: false }) }, {
      router, tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } },
      context: {
        prepareForModel: async input => ({ messages: input.messages, systemPromptParts: [], tools: input.tools, diagnostics: [], boundaries: [] }),
        applyToolResults: async input => ({ messages: input.messages, diagnostics: [] }), captureTurn: async () => undefined,
      },
    });
    const events = [];
    for await (const event of loop.run({ turn: { sessionId: "cancel-s", turnId: "cancel-t", messages: request.messages },
      execution: { abortSignal: controller.signal } })) events.push(event);
    const completed = events.find(e => e.type === "turn_completed");
    assert.equal(completed?.result.type, "aborted");
    assert.equal(events.some(e => e.type === "turn_failed"), false);
  } finally { await router.shutdown(); }
});
