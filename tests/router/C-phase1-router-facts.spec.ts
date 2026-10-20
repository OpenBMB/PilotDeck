import assert from "node:assert/strict";
import test from "node:test";

import { createModelRuntime, ModelInvocationProviderRegistry, type CanonicalModelRequest, type ModelInvocationProvider } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import type { InvocationLogRecord, ModelInvocationLogSink } from "../../src/storage/invocationStorage.js";
import { createRegistryRouterModelInvocationPort } from "../../src/router/provider/RouterModelInvocationPort.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { classifyAndRoute } from "../../src/router/tokenSaver/classifyAndRoute.js";
import type { AgentRouterRuntime } from "../../src/agent/runtime/AgentRuntimeDependencies.js";

const request: CanonicalModelRequest = {
  provider: "test", model: "model", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
};

for (const scenario of ["unchanged", "spread", "clone", "other-port", "removed", "materialize", "legacy"] as const) {
  test(`prepared Router generation binding handles ${scenario}`, async () => {
    let generation: number | undefined = 1;
    let sends = 0;
    const router = {
      ...(scenario === "legacy" ? {} : { getProviderGeneration: () => generation }),
      async decide() {
        return { provider: "test", model: "model", scenarioType: "default", resolvedFrom: "scenario",
          isSubagent: false, orchestrating: false, mutations: {} };
      },
      materializeRequest(_decision, candidate) {
        if (scenario === "materialize") generation = 2;
        return candidate;
      },
      async *execute() { sends += 1; yield { type: "text_delta", text: "done" }; },
    } satisfies Pick<AgentRouterRuntime, "decide" | "execute" | "materializeRequest" | "getProviderGeneration">;
    const runtime = router as unknown as AgentRouterRuntime;
    const port = createRouterModelInvokerPort(runtime);
    const context = { sessionId: "session", turnId: "turn", runId: "run", invocationId: "call" };
    if (scenario === "materialize") {
      await assert.rejects(port.prepare({ request, context }), { code: "prepared_provider_replaced" });
      assert.equal(sends, 0);
      return;
    }
    const prepared = await port.prepare({ request, context });
    const candidate = scenario === "spread" ? { ...prepared }
      : scenario === "clone" ? structuredClone(prepared) : prepared;
    const consumer = scenario === "other-port" ? createRouterModelInvokerPort(runtime) : port;
    if (scenario === "removed") generation = undefined;
    if (scenario === "legacy") generation = 2;
    const consume = async () => { for await (const _event of consumer.stream({ prepared: candidate, context })) {} };
    if (["clone", "other-port", "removed"].includes(scenario)) {
      await assert.rejects(consume(), { code: "prepared_provider_replaced" });
      assert.equal(sends, 0);
    } else {
      await consume();
      assert.equal(sends, 1);
    }
  });
}

for (const phase of ["before", "response", "retry"] as const) {
  test(`direct judge preserves cancellation at ${phase} without admitting another request`, async () => {
    const controller = new AbortController();
    const cancellation = new Error("direct judge cancelled");
    let calls = 0;
    if (phase === "before") controller.abort(cancellation);
    const classifying = classifyAndRoute({
      config: { enabled: true, judgeTimeoutMs: 5000,
        judge: { id: "test/model", provider: "test", model: "model" }, defaultTier: "medium",
        tiers: { medium: { model: { id: "test/model", provider: "test", model: "model" } } } },
      messages: request.messages, abortSignal: controller.signal,
      judgeRuntime: { async complete() {
        calls += 1;
        if (phase === "retry") throw new Error("network request failed");
        controller.abort(cancellation);
        return { role: "assistant", content: [{ type: "text", text: "<tier>medium</tier>" }], finishReason: "stop" };
      } },
    });
    const rejected = assert.rejects(classifying, error => error === cancellation
      || error instanceof Error && error.name === "AbortError" && error.cause === cancellation);
    if (phase === "retry") {
      await new Promise<void>(resolve => setImmediate(resolve));
      controller.abort(cancellation);
    }
    await rejected;
    assert.equal(calls, phase === "before" ? 0 : 1);
  });
}

for (const phase of ["before", "custom", "judge"] as const) {
  test(`Router judge cancellation at ${phase} prevents further admission and decision publication`, async () => {
    const controller = new AbortController();
    const cancellation = new Error(`cancel at ${phase}`);
    let customCalls = 0;
    let judgeCalls = 0;
    let decisions = 0;
    const input = { request, sessionId: "session", isMainAgent: true, abortSignal: controller.signal };
    if (phase === "before") controller.abort(cancellation);
    const model = createModelRuntime(parseModelConfig({ providers: { test: {
      protocol: "openai", url: "https://example.test/v1", apiKey: "test-key", models: { model: {} },
    } } }));
    const router = createRouterRuntime({
      enabled: true, scenarios: { default: { id: "test/model", provider: "test", model: "model" } },
      customRouter: { extensionId: "custom" }, stats: { enabled: false },
      tokenSaver: { enabled: true, judge: { id: "test/model", provider: "test", model: "model" },
        defaultTier: "medium", judgeTimeoutMs: 5000,
        tiers: { medium: { model: { id: "test/model", provider: "test", model: "model" } } } },
    }, {
      modelRuntime: model,
      events: { emit(event) { if (event.type === "pilotdeck_router_decision") decisions += 1; } },
      customRouterRegistry: { lookupRouter: () => ({ id: "custom", async decide() {
        customCalls += 1;
        if (phase === "custom") {
          controller.abort(cancellation);
          input.abortSignal = new AbortController().signal;
        }
        return undefined;
      } }) },
      judgeInvoker: { async complete() {
        judgeCalls += 1;
        if (phase === "judge") controller.abort(cancellation);
        return { role: "assistant", content: [{ type: "text", text: "<tier>medium</tier>" }], finishReason: "stop" };
      } },
    });
    try {
      await assert.rejects(router.decide(input), error => error === cancellation);
      assert.equal(customCalls, phase === "before" ? 0 : 1);
      assert.equal(judgeCalls, phase === "judge" ? 1 : 0);
      assert.equal(decisions, 0);
    } finally { await router.shutdown(); }
  });
}

test("Router judge obeys the prepared absolute deadline and drains before rejection", async t => {
  const now = Date.parse("2026-10-19T00:00:00.000Z");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now });
  let enter!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  let release!: () => void;
  const cleanup = new Promise<void>(resolve => { release = resolve; });
  let aborted = false;
  let drained = false;
  let decisions = 0;
  const model = createModelRuntime(parseModelConfig({ providers: { test: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "test-key", models: { model: {} },
  } } }));
  const router = createRouterRuntime({
    enabled: true, scenarios: { default: { id: "test/model", provider: "test", model: "model" } },
    stats: { enabled: false }, tokenSaver: { enabled: true, judgeTimeoutMs: 5000,
      judge: { id: "test/model", provider: "test", model: "model" }, defaultTier: "medium",
      tiers: { medium: { model: { id: "test/model", provider: "test", model: "model" } } } },
  }, { modelRuntime: model,
    events: { emit(event) { if (event.type === "pilotdeck_router_decision") decisions += 1; } },
    judgeInvoker: { async complete(_request, options) {
      await new Promise<void>(resolve => {
        options!.signal!.addEventListener("abort", () => { aborted = true; resolve(); }, { once: true });
        enter();
      });
      await cleanup;
      drained = true;
      options!.signal!.throwIfAborted();
      throw new Error("expected deadline cancellation");
    } },
  });
  let finished = false;
  const preparing = assert.rejects(createRouterModelInvokerPort(router).prepare({ request,
    context: { sessionId: "session", turnId: "turn", runId: "run",
      operationDeadline: new Date(now + 20).toISOString() },
  }), { code: "DEADLINE_EXCEEDED" }).then(() => { finished = true; });
  try {
    await entered;
    t.mock.timers.tick(20);
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(aborted, true);
    assert.equal(finished, false);
    assert.equal(drained, false);
  } finally { release(); await preparing; await router.shutdown(); }
  assert.equal(drained, true);
  assert.equal(decisions, 0);
});

test("Router judge watchdog waits for the original request cleanup before publishing fallback", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let enter!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  let release!: () => void;
  const cleanup = new Promise<void>(resolve => { release = resolve; });
  let aborted = false;
  let drained = false;
  let decisions = 0;
  const model = createModelRuntime(parseModelConfig({ providers: { test: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "test-key", models: { model: {} },
  } } }));
  const router = createRouterRuntime({
    enabled: true, scenarios: { default: { id: "test/model", provider: "test", model: "model" } },
    stats: { enabled: false }, tokenSaver: { enabled: true, judgeTimeoutMs: 500,
      judge: { id: "test/model", provider: "test", model: "model" }, defaultTier: "medium",
      tiers: { medium: { model: { id: "test/model", provider: "test", model: "model" } } } },
  }, { modelRuntime: model,
    events: { emit(event) { if (event.type === "pilotdeck_router_decision") decisions += 1; } },
    judgeInvoker: { async complete(_request, options) {
      await new Promise<void>(resolve => {
        options!.signal!.addEventListener("abort", () => { aborted = true; resolve(); }, { once: true });
        enter();
      });
      await cleanup;
      drained = true;
      options!.signal!.throwIfAborted();
      throw new Error("expected watchdog cancellation");
    } },
  });
  let finished = false;
  const preparing = createRouterModelInvokerPort(router).prepare({ request,
    context: { sessionId: "session", turnId: "turn", runId: "run" },
  }).finally(() => { finished = true; });
  try {
    await entered;
    t.mock.timers.tick(500);
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(aborted, true);
    assert.equal(drained, false);
    assert.equal(finished, false, "watchdog fallback must await the admitted judge request cleanup");
    assert.equal(decisions, 0);
  } finally {
    release();
    await preparing;
    await new Promise<void>(resolve => setImmediate(resolve));
    await router.shutdown();
  }
  assert.equal(drained, true);
});

function fixture(enabled: boolean) {
  let sends = 0;
  const staged: InvocationLogRecord[] = [];
  const appended: InvocationLogRecord[] = [];
  const sink: ModelInvocationLogSink = {
    stage(record) { staged.push(record); },
    async append(record) { appended.push(record); },
  };
  const model = createModelRuntime(parseModelConfig({ providers: { test: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "test-key", models: { model: {} },
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  } } }), { fetch: async () => {
    sends += 1;
    return new Response('data: {"choices":[{"delta":{"content":"done"}}]}\n\n' +
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
    { headers: { "content-type": "text/event-stream" } });
  } });
  const router = createRouterRuntime({
    enabled, scenarios: { default: { id: "test/model", provider: "test", model: "model" } },
    fallback: { default: [], maxFallbacks: 0 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: false },
  }, { modelRuntime: model });
  return { router, sink, staged, appended, sends: () => sends };
}

for (const enabled of [true, false]) {
  test(`explicit sink without a workspace refuses provider admission with router enabled=${enabled}`, async () => {
    const f = fixture(enabled);
    try {
      const decision = await f.router.decide({ request, sessionId: "session", isMainAgent: true });
      for (const workspaceId of [undefined, "", "   "]) {
        await assert.rejects(async () => {
          for await (const _event of f.router.execute(decision, request, {
            sessionId: "session", turnId: "turn", invocationLogSink: f.sink, workspaceId,
          })) { /* drain */ }
        }, { code: "invocation_scope_required" });
      }
      assert.equal(f.sends(), 0);
      assert.equal(f.staged.length, 0);
      assert.equal(f.appended.length, 0);
    } finally { await f.router.shutdown(); }
  });

  test(`explicit scoped sink records provider facts without snapshot config with router enabled=${enabled}`, async () => {
    const f = fixture(enabled);
    try {
      const decision = await f.router.decide({ request, sessionId: "session", isMainAgent: true });
      for await (const _event of f.router.execute(decision, request, {
        sessionId: "session", turnId: "turn", runId: "run", logicalCallId: "logical-call",
        invocationLogSink: f.sink, workspaceId: "workspace",
      })) { /* drain */ }
      assert.equal(f.sends(), 1);
      assert.equal(f.staged.length, 1);
      assert.equal(f.appended.length, 1);
      assert.equal(f.appended[0]?.workspaceId, "workspace");
      assert.equal(f.appended[0]?.logicalCallId, "logical-call");
      assert.equal(f.appended[0]?.requestLogId, f.staged[0]?.requestLogId);
      assert.equal(f.appended[0]?.outcome, "success");
      assert.equal(f.appended[0]?.responseComplete, true);
    } finally { await f.router.shutdown(); }
  });
}

for (const enabled of [true, false]) {
for (const replacementWindow of enabled ? ["before-stream", "execute-materialize", "before-first-pull"] as const
  : ["before-stream", "before-first-pull"] as const) {
test(`a prepared Router call rejects provider replacement at ${replacementWindow} with enabled=${enabled}`, async () => {
  const registry = new ModelInvocationProviderRegistry();
  let sends = 0;
  let materializations = 0;
  const provider = (): ModelInvocationProvider => ({
    providerId: "test",
    async *stream() { sends += 1; yield { type: "text_delta", text: "new generation" }; },
    async complete() { throw new Error("unused"); },
    getCapabilities: () => ({ supportsToolUse: true, supportsStreaming: true, supportsParallelToolCalls: false,
      supportsThinking: false, supportsJsonSchema: false, supportsSystemPrompt: true, supportsPromptCache: false,
      maxContextTokens: 8192, maxOutputTokens: 1024 }),
    getMultimodal: () => ({ input: ["text"] }), getProviderProtocol: () => "openai",
    getProviderBaseUrl: () => "https://example.test/v1",
  });
  registry.register(provider());
  const router = createRouterRuntime({ enabled,
    scenarios: { default: { id: "test/model", provider: "test", model: "model" } },
    fallback: { default: [], maxFallbacks: 0 }, stats: { enabled: false },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
  }, { modelInvoker: createRegistryRouterModelInvocationPort(registry),
    requestMaterializer: { materialize(_decision, candidate) {
      materializations += 1;
      if (replacementWindow === "execute-materialize" && materializations === 2) registry.replace(provider());
      return candidate;
    } },
  });
  try {
    const port = createRouterModelInvokerPort(router);
    const context = { sessionId: "session", turnId: "turn", runId: "run", invocationId: "call" };
    const prepared = await port.prepare({ request, context });
    if (replacementWindow === "before-stream") {
      const replacement = registry.replace(provider());
      await replacement.retired;
    }
    if (replacementWindow === "before-first-pull") {
      const decision = prepared.opaque as Awaited<ReturnType<typeof router.decide>>;
      const iterator = router.execute(decision, prepared.request, context)[Symbol.asyncIterator]();
      const replacement = registry.replace(provider());
      await replacement.retired;
      await assert.rejects(iterator.next(), { code: "prepared_provider_replaced" });
      assert.equal(sends, 0);
      return;
    }
    await assert.rejects(async () => {
      for await (const _event of port.stream({ prepared, context })) { /* drain */ }
    }, { code: "prepared_provider_replaced" });
    assert.equal(sends, 0);
  } finally { await router.shutdown(); await registry.dispose(); }
});
}
}
