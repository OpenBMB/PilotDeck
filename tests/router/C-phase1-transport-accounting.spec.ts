import assert from "node:assert/strict";
import test from "node:test";
import { GenerateContentResponse } from "@google/genai";
import { createModelRuntime, type CanonicalModelEvent, type CanonicalModelRequest, type ModelRuntime } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { complete, streamModel, type ModelRuntimeOptions } from "../../src/model/streaming/streamModel.js";
import type { ModelAttemptAccounting } from "../../src/model/protocol/accounting.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";

const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "call" };
function config(protocol: "openai" | "google" = "openai") {
  return parseModelConfig({ providers: { p: { protocol, url: "https://example.test/v1", apiKey: "test",
    retry: { requestMaxRetries: 2, streamMaxRetries: 2, baseDelayMs: 0, jitter: 0 }, models: { m: {} } } } });
}
function response(partial = false) {
  return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "hello" }, ...(partial ? {} : { finish_reason: "stop" }) }],
    usage: { prompt_tokens: 5, completion_tokens: 2, cost: 0.04 } })}\n\n${partial ? "" : "data: [DONE]\n\n"}`,
  { headers: { "content-type": "text/event-stream" } });
}
function fixture(model: ModelRuntime, enabled: boolean) {
  const records: RouterStatsRecord[] = [];
  const router = createRouterRuntime({ enabled, scenarios: { default: { id: "p/m", provider: "p", model: "m" } },
    stats: { enabled: false } }, { modelRuntime: model, usageObserver: {
    stats: new TokenStatsCollector({ enabled: false }), getSessionUsage: () => undefined, observeSessionUsage() {},
    observeRequest(record) { records.push(record); }, async dispose() {},
  } });
  return { router, records, port: createRouterModelInvokerPort(router) };
}
async function drain(stream: AsyncIterable<CanonicalModelEvent>) { for await (const _event of stream) {} }

for (const enabled of [false, true]) {
  for (const exhausted of [false, true]) {
    test(`native per-send accounting reaches original M13 enabled=${enabled} exhausted=${exhausted}`, async () => {
      let sends = 0;
      const model = createModelRuntime(config(), { fetch: async () => {
        sends++;
        if (exhausted || sends < 3) throw Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" });
        return response();
      } });
      const f = fixture(model, enabled);
      try {
        const prepared = await f.port.prepare({ request, context });
        await drain(f.port.stream({ prepared, context }));
        const bill = (await f.port.settleInvocation!({ prepared, context }))!;
        assert.equal(sends, 3);
        assert.equal(bill.coverage, "attempts");
        assert.equal(bill.attempts.length, 3);
        assert.equal(new Set(bill.attempts.map(a => a.attemptId)).size, 3);
        assert.deepEqual(bill.attempts.slice(0, 2).map(a => [a.status, a.usageSource, a.usage, a.costUsd, a.costSource]),
          [["failed", "unknown", undefined, undefined, "unknown"], ["failed", "unknown", undefined, undefined, "unknown"]]);
        assert.equal(bill.knownCostUsd, exhausted ? 0 : 0.04);
        assert.equal(f.records.length, 3);
        assert.deepEqual(bill.completeness, { unknownUsageCount: exhausted ? 3 : 2, unknownCostCount: exhausted ? 3 : 2, legacyUnknownCount: 0 });
        assert.deepEqual(await f.port.settleInvocation!({ prepared, context }), bill);
      } finally { await f.router.shutdown(); }
    });
  }

  for (const scenario of ["partial", "cancel", "return"] as const) {
    test(`native ${scenario} retains reported usage after close enabled=${enabled}`, async () => {
      const controller = new AbortController();
      const f = fixture(createModelRuntime(config(), { fetch: async () => response(scenario === "partial") }), enabled);
      try {
        const execution = { ...context, abortSignal: controller.signal };
        const prepared = await f.port.prepare({ request, context: execution });
        const stream = f.port.stream({ prepared, context: execution });
        for await (const event of stream) {
          if (event.type === "text_delta" && scenario !== "partial") {
            if (scenario === "cancel") controller.abort(new Error("cancel after content"));
            break;
          }
        }
        const bill = (await f.port.settleInvocation!({ prepared, context: execution }))!;
        assert.equal(bill.coverage, "attempts");
        assert.equal(bill.attempts.length, 1);
        assert.equal(bill.attempts[0]?.usage?.inputTokens, 5);
        assert.equal(bill.attempts[0]?.costUsd, 0.04);
        assert.equal(bill.attempts[0]?.status, scenario === "partial" ? "failed" : "cancelled");
        assert.equal(f.records.length, 1);
      } finally { await f.router.shutdown(); }
    });
  }

  test(`native zero-send callback is an empty authoritative array enabled=${enabled}`, async () => {
    let sends = 0;
    const f = fixture(createModelRuntime(config(), { fetch: async () => { sends++; return response(); } }), enabled);
    const controller = new AbortController();
    try {
      const execution = { ...context, abortSignal: controller.signal, workspaceId: "w", invocationLogSink: {
        stage() { controller.abort(new Error("cancel before send")); }, async append() {},
      } };
      const prepared = await f.port.prepare({ request, context: execution });
      await assert.rejects(drain(f.port.stream({ prepared, context: execution })), /cancel before send/);
      const bill = (await f.port.settleInvocation!({ prepared, context: execution }))!;
      assert.equal(sends, 0);
      assert.equal(bill.coverage, "attempts");
      assert.deepEqual(bill.attempts, []);
      assert.deepEqual(bill.completeness, { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 });
      assert.equal(f.records.length, 0);
    } finally { await f.router.shutdown(); }
  });

  for (const callback of ["none", "repeat", "conflict"] as const) {
    test(`custom provider ${callback} callback preserves coverage and deduplicates enabled=${enabled}`, async () => {
      const model = createModelRuntime(config());
      const fact: ModelAttemptAccounting = { attemptId: "actual", provider: "p", model: "m", status: "completed",
        usage: { inputTokens: 2, nativeCost: 0.1 }, usageSource: "provider", costUsd: 0.1, costSource: "provider_reported" };
      model.stream = async function* (_request, options) {
        try { yield { type: "usage", usage: fact.usage! }; yield { type: "message_end", finishReason: "stop" }; }
        finally {
          if (callback !== "none") {
            options?.onTransportAccounting?.([fact]);
            options?.onTransportAccounting?.([callback === "conflict" ? { ...fact, usage: { nativeCost: 100 } } : fact]);
          }
        }
      };
      const f = fixture(model, enabled);
      try {
        const prepared = await f.port.prepare({ request, context });
        if (callback === "conflict") await assert.rejects(drain(f.port.stream({ prepared, context })), { code: "accounting_attempt_conflict" });
        else await drain(f.port.stream({ prepared, context }));
        const bill = (await f.port.settleInvocation!({ prepared, context }))!;
        assert.equal(bill.coverage, callback === "none" ? "single_attempt_estimate" : "attempts");
        assert.equal(bill.attempts.length, 1);
        assert.equal(bill.knownCostUsd, 0.1);
        assert.equal(f.records.length, 1);
      } finally { await f.router.shutdown(); }
    });
  }
}

for (const stream of [false, true]) {
  for (const zero of [false, true]) {
    test(`direct ${stream ? "stream" : "complete"} publishes exactly once zero=${zero}`, async () => {
      let callbacks = 0, sends = 0;
      let facts: readonly ModelAttemptAccounting[] | undefined;
      const controller = new AbortController();
      if (zero) controller.abort(new Error("cancel before send"));
      const options: ModelRuntimeOptions = { signal: controller.signal, onTransportAccounting(attempts) { callbacks++; facts = attempts; },
        fetch: async () => {
          sends++;
          return stream ? response() : new Response(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 3, completion_tokens: 1, cost: 0.2 } }));
        } };
      const call = stream ? drain(streamModel(request, config(), options)) : complete(request, config(), options);
      if (zero) await assert.rejects(call, /cancel before send/); else await call;
      assert.equal(callbacks, 1);
      assert.equal(sends, zero ? 0 : 1);
      assert.equal(facts?.length, sends);
      if (!zero) assert.equal(facts?.[0]?.usage?.inputTokens, stream ? 5 : 3);
    });
  }
}

test("Google finalizer usage reaches settlement only after actual drain", async () => {
  let release!: () => void, closing!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { closing = resolve; });
  let callbacks = 0, facts: readonly ModelAttemptAccounting[] | undefined;
  const model = createModelRuntime(config("google"), { onTransportAccounting(attempts) { callbacks++; facts = attempts; },
    googleClientFactory: () => ({ models: { async generateContent() { throw new Error("unused"); }, async generateContentStream() {
      return (async function* () {
        try { yield Object.assign(new GenerateContentResponse(), { candidates: [{ content: { parts: [{ text: "hello" }] } }] }); }
        finally { closing(); await gate; yield Object.assign(new GenerateContentResponse(), { usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 2 } }); }
      })();
    } } }) });
  const iterator = model.stream(request)[Symbol.asyncIterator]();
  while ((await iterator.next()).value?.type !== "text_delta") {}
  const close = iterator.return!();
  await entered;
  assert.equal(callbacks, 0);
  release();
  await close;
  assert.equal(callbacks, 1);
  assert.equal(facts?.[0]?.usage?.inputTokens, 7);
});

test("native fallback keeps actual send identities and each provider's reported facts", async () => {
  const cfg = config();
  cfg.providers.backup = { ...cfg.providers.p!, id: "backup" };
  let sends = 0;
  const rawIds: string[] = [];
  const model = createModelRuntime(cfg, { fetch: async () => {
    sends++;
    return sends === 1 ? new Response('{"error":{"message":"model not found"}}', { status: 404 }) : response();
  } });
  const router = createRouterRuntime({ enabled: true, scenarios: { default: { id: "p/m", provider: "p", model: "m" } },
    fallback: { default: [{ id: "backup/m", provider: "backup", model: "m" }], maxFallbacks: 1 }, stats: { enabled: false } }, { modelRuntime: model });
  const port = createRouterModelInvokerPort(router, { workspaceId: "w", invocationLogSink: {
    stage(record) { rawIds.push(record.requestId); }, async append() {},
  } });
  try {
    const prepared = await port.prepare({ request, context });
    await drain(port.stream({ prepared, context }));
    const bill = (await port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.coverage, "attempts");
    assert.equal(sends, 2);
    assert.deepEqual(bill.attempts.map(a => a.attemptId), rawIds);
    assert.deepEqual(bill.attempts.map(a => [a.provider, a.usageSource]), [["p", "unknown"], ["backup", "provider"]]);
    assert.equal(bill.knownCostUsd, 0.04);
  } finally { await router.shutdown(); }
});

test("repeated identical attempt inside one callback is charged once", async () => {
  const model = createModelRuntime(config());
  const fact: ModelAttemptAccounting = { attemptId: "same", provider: "p", model: "m", status: "completed",
    usage: { nativeCost: 0.2 }, usageSource: "provider", costSource: "provider_reported", costUsd: 0.2 };
  model.stream = async function* (_request, options) {
    yield { type: "message_end", finishReason: "stop" };
    options?.onTransportAccounting?.([fact, structuredClone(fact)]);
  };
  const f = fixture(model, true);
  try {
    const prepared = await f.port.prepare({ request, context });
    await drain(f.port.stream({ prepared, context }));
    const bill = (await f.port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.attempts.length, 1);
    assert.equal(bill.knownCostUsd, 0.2);
    assert.deepEqual(bill.completeness, { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 });
    assert.equal(f.records.length, 1);
  } finally { await f.router.shutdown(); }
});

test("raw stage rejection publishes zero sends and preserves original failure", async () => {
  const error = new Error("stage unavailable");
  let sends = 0, callbacks = 0;
  await assert.rejects(drain(streamModel(request, config(), { fetch: async () => { sends++; return response(); },
    invocation: { context: { workspaceId: "w", sessionId: "s", turnId: "t", runId: "r", logicalCallId: "call", caller: "agent" },
      sink: { stage() { throw error; }, async append() {} } },
    onTransportAccounting(facts) { callbacks++; assert.deepEqual(facts, []); },
  })), failure => failure === error);
  assert.equal(sends, 0);
  assert.equal(callbacks, 1);
});

test("native execution and callback failures both remain observable", async () => {
  const callbackError = new Error("consumer failed");
  await assert.rejects(complete(request, config(), { fetch: async () => { throw new Error("socket hang up"); },
    onTransportAccounting(facts) { assert.equal(facts.length, 1); throw callbackError; },
  }), error => error instanceof AggregateError && error.errors[1] === callbackError
    && (error.errors[0] as { error?: { code?: string } }).error?.code === "RESULT_UNKNOWN");
});

test("stats failure does not discard native facts from the original settlement", async () => {
  const model = createModelRuntime(config(), { fetch: async () => response() });
  const f = fixture(model, true);
  const original = f.records.push;
  f.records.push = () => { throw new Error("stats failed"); };
  try {
    const prepared = await f.port.prepare({ request, context });
    await assert.rejects(drain(f.port.stream({ prepared, context })), /stats failed/);
    const bill = (await f.port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.coverage, "attempts");
    assert.equal(bill.attempts.length, 1);
    assert.equal(bill.attempts[0]?.usage?.inputTokens, 5);
    assert.equal(bill.knownCostUsd, 0.04);
  } finally { f.records.push = original; await f.router.shutdown(); }
});

test("nonstreaming stream adapter publishes its complete retries once", async () => {
  let sends = 0, callbacks = 0;
  let facts: readonly ModelAttemptAccounting[] = [];
  await drain(streamModel({ ...request, stream: false }, config(), { onTransportAccounting(attempts) { callbacks++; facts = attempts; },
    fetch: async () => {
      sends++;
      if (sends === 1) throw Object.assign(new Error("connect refused"), { code: "ECONNREFUSED" });
      return new Response(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }], usage: { prompt_tokens: 4 } }));
    } }));
  assert.equal(callbacks, 1);
  assert.equal(sends, 2);
  assert.deepEqual(facts.map(fact => [fact.status, fact.usageSource]), [["failed", "unknown"], ["completed", "provider"]]);
});

test("cancellation during retry delay keeps the previous actual attempt failed", async () => {
  const controller = new AbortController();
  let facts: readonly ModelAttemptAccounting[] = [], callbacks = 0;
  await assert.rejects(drain(streamModel(request, config(), { signal: controller.signal,
    retryPolicy: { decide: () => ({ maxRetries: 2, delayMs: 1000 }) },
    fetch: async () => {
      setImmediate(() => controller.abort(new Error("cancel retry delay")));
      throw Object.assign(new Error("connect refused"), { code: "ECONNREFUSED" });
    }, onTransportAccounting(attempts) { callbacks++; facts = attempts; },
  })), /cancel retry delay/);
  assert.equal(callbacks, 1);
  assert.equal(facts.length, 1);
  assert.equal(facts[0]?.status, "failed");
  assert.equal(facts[0]?.costUsd, undefined);
});

test("total-only usage remains known usage with unknown cost", async () => {
  const model = createModelRuntime(config(), { fetch: async () => new Response(
    'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"total_tokens":7}}\n\ndata: [DONE]\n\n',
    { headers: { "content-type": "text/event-stream" } }) });
  const f = fixture(model, true);
  try {
    const prepared = await f.port.prepare({ request, context });
    await drain(f.port.stream({ prepared, context }));
    const bill = (await f.port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.attempts[0]?.usageSource, "provider");
    assert.equal(bill.attempts[0]?.usage?.totalTokens, 7);
    assert.equal(bill.attempts[0]?.costUsd, undefined);
    assert.equal(bill.attempts[0]?.costSource, "unknown");
    assert.deepEqual(bill.completeness, { unknownUsageCount: 0, unknownCostCount: 1, legacyUnknownCount: 0 });
    assert.equal(f.records.length, 1);
    assert.equal(f.records[0]?.cost, undefined);
  } finally { await f.router.shutdown(); }
});

for (const streaming of [false, true]) {
  test(`Google ${streaming ? "stream" : "complete"} reports SDK retries and usage after close`, async () => {
    let sends = 0, callbacks = 0;
    let facts: readonly ModelAttemptAccounting[] = [];
    const generate = () => {
      sends++;
      if (sends === 1) throw Object.assign(new Error("connect refused"), { code: "ECONNREFUSED" });
      return Object.assign(new GenerateContentResponse(), { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "done" }] } }],
        usageMetadata: { promptTokenCount: 9, candidatesTokenCount: 3 } });
    };
    const options: ModelRuntimeOptions = { onTransportAccounting(attempts) { callbacks++; facts = attempts; }, googleClientFactory: () => ({ models: {
      async generateContent() { return generate(); }, async generateContentStream() {
        const value = generate();
        return (async function* () { yield value; })();
      },
    } }) };
    if (streaming) await drain(streamModel(request, config("google"), options));
    else await complete(request, config("google"), options);
    assert.equal(sends, 2);
    assert.equal(callbacks, 1);
    assert.deepEqual(facts.map(fact => [fact.status, fact.usageSource]), [["failed", "unknown"], ["completed", "provider"]]);
    assert.equal(facts[1]?.usage?.inputTokens, 9);
    assert.equal(facts[1]?.costUsd, undefined);
  });
}
