import assert from "node:assert/strict";
import test from "node:test";
import {
  createModelRuntime, createModelRuntimeFromProviderRegistry, createNativeModelInvocationProvider,
  ModelInvocationProviderRegistry, parseModelConfig,
  type CanonicalModelEvent, type CanonicalModelRequest,
  type ModelInvocationProvider, type ModelRuntime,
} from "../../../src/model/index.js";
import type { CanonicalUsageMode } from "../../../src/model/protocol/canonical.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../src/model/protocol/capabilities.js";
import type { ModelAttemptAccounting } from "../../../src/model/protocol/accounting.js";
import type { ModelRuntimeOptions } from "../../../src/model/streaming/streamModel.js";
import { copySupportedUsageModes } from "../../../src/model/streaming/usageMode.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import {
  createNativeRouterModelInvocationPort, createRegistryRouterModelInvocationPort,
} from "../../../src/router/provider/RouterModelInvocationPort.js";
import type { RouterDecision, RouterExecuteContext } from "../../../src/router/protocol/decision.js";

const request: CanonicalModelRequest = { provider: "primary", model: "model",
  messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
const decision: RouterDecision = { provider: "primary", model: "model", scenarioType: "default",
  isSubagent: false, orchestrating: false, resolvedFrom: "scenario", mutations: {} };
const config = parseModelConfig({ providers: { primary: {
  protocol: "openai", url: "https://primary.test/v1", apiKey: "test-key", models: { model: {} },
} } });
const modes: readonly CanonicalUsageMode[] = ["snapshot", "delta"];
function provider(id = "primary", supported?: readonly CanonicalUsageMode[]): ModelInvocationProvider {
  return { providerId: id,
    stream: async function* () { yield { type: "text_delta", text: id }; },
    complete: async () => ({ role: "assistant", content: [{ type: "text", text: id }], finishReason: "stop" }),
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai", getProviderBaseUrl: () => `https://${id}.test`,
    ...(supported ? { getSupportedUsageModes: () => supported } : {}),
  };
}
async function drain(stream: AsyncIterable<CanonicalModelEvent>): Promise<CanonicalModelEvent[]> {
  const result: CanonicalModelEvent[] = [];
  for await (const event of stream) result.push(event);
  return result;
}
const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;

test("native declarations are immutable local capabilities and static runtime invents no generation", () => {
  const runtime = createModelRuntime(config);
  const native = createNativeModelInvocationProvider(config.providers.primary!);
  for (const value of [runtime.getSupportedUsageModes!("primary"), native.getSupportedUsageModes!()]) {
    assert.deepEqual(value, modes);
    assert.equal(Object.isFrozen(value), true);
    assert.throws(() => (value as CanonicalUsageMode[]).push("delta"), TypeError);
  }
  assert.equal(runtime.getSupportedUsageModes!("missing"), undefined);
  assert.equal(runtime.getSupportedUsageModes!("primary", 0), undefined);
  assert.equal(runtime.getProviderGeneration, undefined);
  assert.equal(copySupportedUsageModes(["snapshot", "other"]), undefined);
  assert.equal(copySupportedUsageModes(new Array(1)), undefined);
  assert.deepEqual(copySupportedUsageModes([]), []);
});

test("custom and borrowed producers remain unknown without their own declaration", async () => {
  const registry = new ModelInvocationProviderRegistry();
  registry.register(provider());
  try {
    const facade = createModelRuntimeFromProviderRegistry(registry);
    assert.equal(facade.getSupportedUsageModes!("primary"), undefined);
    const borrowed: ModelRuntime = { ...facade, getProviderGeneration: undefined, getSupportedUsageModes: undefined };
    const port = createNativeRouterModelInvocationPort(borrowed);
    assert.equal(port.getSupportedUsageModes, undefined);
    assert.equal(port.getProviderGeneration, undefined);
    const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, { modelInvoker: port });
    try {
      assert.equal(router.getSupportedUsageModes!("primary"), undefined);
      assert.deepEqual(await drain(router.execute(decision, request, { sessionId: "s", turnId: "t" })),
        [{ type: "text_delta", text: "primary" }]);
      await assert.rejects(drain(router.execute(decision, request, { sessionId: "s", turnId: "t", usageMode: "snapshot" })),
        code("model_usage_mode_unsupported"));
    } finally { await router.shutdown(); }
  } finally { await registry.dispose(); }
});

test("registry queries copy declarations and reject stale or replaced entries", async () => {
  const registry = new ModelInvocationProviderRegistry();
  const mutable: CanonicalUsageMode[] = ["snapshot"];
  const first = registry.register(provider("primary", mutable));
  try {
    const copied = registry.getSupportedUsageModes("primary", first.generation)!;
    mutable.push("delta");
    assert.deepEqual(copied, ["snapshot"]);
    assert.equal(Object.isFrozen(copied), true);
    assert.equal(registry.getSupportedUsageModes("primary", first.generation + 1), undefined);
    await registry.replace({ ...provider("primary", modes), getSupportedUsageModes() {
      registry.replace(provider("primary", []));
      return modes;
    } }).retired;
    assert.equal(registry.getSupportedUsageModes("primary"), undefined);
    assert.deepEqual(registry.getSupportedUsageModes("primary"), []);
  } finally { await registry.dispose(); }
});

test("stream keeps the actual accepted lease and complete admission failures release it", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let oldSends = 0;
  let newSends = 0;
  let completes = 0;
  const first = registry.register({ ...provider("primary", modes), stream: async function* () {
    oldSends++;
    yield { type: "text_delta", text: "old" };
  } });
  try {
    const stream = registry.stream(request, { usageMode: "snapshot", expectedProviderGeneration: first.generation });
    const replacement = registry.replace({ ...provider(), stream: async function* () { newSends++; },
      complete: async () => { completes++; throw new Error("must not send"); } });
    assert.deepEqual(await drain(stream), [{ type: "text_delta", text: "old" }]);
    await replacement.retired;
    assert.equal(oldSends, 1);
    assert.equal(newSends, 0);
    assert.throws(() => registry.stream(request, { usageMode: "snapshot" }), code("model_usage_mode_unsupported"));
    await assert.rejects(registry.complete(request, { usageMode: "snapshot" }), code("model_usage_mode_unsupported"));
    assert.throws(() => registry.stream(request, { expectedProviderGeneration: first.generation }), code("prepared_provider_replaced"));
    await assert.rejects(registry.complete(request, { expectedProviderGeneration: first.generation }), code("prepared_provider_replaced"));
    assert.equal(completes, 0);
  } finally { await registry.dispose(); }
});

test("lease checks the acquired provider even when its declaration publishes a replacement", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let sends = 0;
  registry.register({ ...provider(), getSupportedUsageModes() {
    registry.replace({ ...provider("primary", modes), stream: async function* () { sends++; } });
    return [];
  } });
  try {
    assert.throws(() => registry.stream(request, { usageMode: "snapshot" }), code("model_usage_mode_unsupported"));
    assert.equal(sends, 0);
  } finally { await registry.dispose(); }
});

function fallbackFixture(supported: boolean, retryHook?: () => void) {
  const registry = new ModelInvocationProviderRegistry();
  const sent: string[] = [];
  const originals: ModelAttemptAccounting[] = [];
  const options: ModelRuntimeOptions[] = [];
  const native = createNativeModelInvocationProvider(config.providers.primary!, {
    fetch: async () => new Response('{"error":{"message":"rejected"}}', { status: 401 }),
  });
  for (const id of ["primary", "backup"]) {
    registry.register({ ...(id === "primary" ? native : provider(id, supported ? modes : undefined)),
      stream: async function* (_request, opts) {
        sent.push(id);
        options.push(opts!);
        if (id === "primary") {
          yield* native.stream(_request, { ...opts, onTransportAccounting(facts) {
            originals.push(...facts);
            opts?.onTransportAccounting?.(facts);
          } });
          return;
        }
        const fact: ModelAttemptAccounting = { attemptId: `original-${id}`, provider: id, model: "model",
          status: retryHook ? "failed" : "completed", usageSource: "unknown", costSource: "unknown" };
        originals.push(fact);
        opts?.onTransportAccounting?.([fact]);
        if (retryHook) yield { type: "error", error: { provider: id, protocol: "openai", code: "auth_error",
          message: "rejected", status: 401, retryable: false } };
        else yield { type: "text_delta", text: "backup" };
      },
    });
  }
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, {
    modelInvoker: createRegistryRouterModelInvocationPort(registry),
    ...(retryHook ? { retryPolicy: { decide() {
      retryHook();
      return { retry: true, maxAttempts: 1, delayMs: 0 };
    } } } : {}),
  });
  const facts: ModelAttemptAccounting[] = [];
  const coverage: string[] = [];
  const ctx: RouterExecuteContext = { sessionId: "s", turnId: "t", usageMode: "snapshot",
    fallbackModels: [{ provider: "backup", model: "model" }],
    onAttemptAccounting: fact => facts.push(fact), onAccountingCoverage: value => coverage.push(value) };
  return { registry, router, sent, originals, options, facts, coverage, ctx };
}

test("unsupported fallback makes zero sends and preserves only original primary facts", async () => {
  const f = fallbackFixture(false);
  try {
    await assert.rejects(drain(f.router.execute(decision, request, f.ctx)), code("model_usage_mode_unsupported"));
    assert.deepEqual(f.sent, ["primary"]);
    assert.deepEqual(f.facts, f.originals);
    assert.deepEqual(f.coverage, ["attempts"]);
  } finally { await f.router.shutdown(); await f.registry.dispose(); }
});

test("supported fallback carries its own generation and delivers original facts once", async () => {
  const f = fallbackFixture(true);
  try {
    const events = await drain(f.router.execute(decision, request, f.ctx));
    assert.ok(events.some(event => event.type === "text_delta" && event.text === "backup"));
    assert.deepEqual(f.sent, ["primary", "backup"]);
    assert.deepEqual(f.facts, f.originals);
    assert.equal(new Set(f.facts.map(fact => fact.attemptId)).size, 2);
    assert.equal(f.facts[1]!.attemptId, "original-backup");
    assert.deepEqual(f.options.map(opts => opts.usageMode), ["snapshot", "snapshot"]);
    assert.deepEqual(f.options.map(opts => opts.expectedProviderGeneration),
      [f.registry.getProviderGeneration("primary"), f.registry.getProviderGeneration("backup")]);
    assert.deepEqual(f.coverage, ["attempts", "attempts"]);
  } finally { await f.router.shutdown(); await f.registry.dispose(); }
});

for (const change of ["generation", "capability"] as const) {
  test(`fallback retry rechecks its bound ${change} and makes no extra send`, async () => {
    let replacementSends = 0;
    const f = fallbackFixture(true, () => {
      if (change === "generation") {
        f.registry.replace({ ...provider("backup", modes), stream: async function* () { replacementSends++; } });
      } else {
        const lease = f.registry.acquire("backup");
        lease.provider.getSupportedUsageModes = () => [];
        lease.release();
      }
    });
    try {
      await assert.rejects(drain(f.router.execute(decision, request, f.ctx)),
        code(change === "generation" ? "prepared_provider_replaced" : "model_usage_mode_unsupported"));
      assert.deepEqual(f.sent, ["primary", "backup"]);
      assert.equal(replacementSends, 0);
      assert.deepEqual(f.facts, f.originals);
      assert.equal(f.facts.length, 2);
      assert.deepEqual(f.coverage, ["attempts", "attempts"]);
    } finally { await f.router.shutdown(); await f.registry.dispose(); }
  });
}

test("Router rechecks replacement during capability query before opening a stream", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let sends = 0;
  registry.register({ ...provider("primary", modes), getSupportedUsageModes() {
    registry.replace({ ...provider("primary", modes), stream: async function* () { sends++; } });
    return modes;
  } });
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, {
    modelInvoker: createRegistryRouterModelInvocationPort(registry),
  });
  const facts: ModelAttemptAccounting[] = [];
  try {
    await assert.rejects(drain(router.execute(decision, request, { sessionId: "s", turnId: "t", usageMode: "snapshot",
      onAttemptAccounting: fact => facts.push(fact) })), code("prepared_provider_replaced"));
    assert.equal(sends, 0);
    assert.deepEqual(facts, []);
  } finally { await router.shutdown(); await registry.dispose(); }
});

test("replacement between Router query and registry acquire rejects without invented facts", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let sends = 0;
  registry.register(provider("primary", modes));
  const invoker = createRegistryRouterModelInvocationPort(registry);
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, { modelInvoker: {
    ...invoker, stream(req, opts) {
      registry.replace({ ...provider("primary", modes), stream: async function* () { sends++; } });
      return invoker.stream(req, opts);
    },
  } });
  const facts: ModelAttemptAccounting[] = [];
  const coverage: string[] = [];
  try {
    await assert.rejects(drain(router.execute(decision, request, { sessionId: "s", turnId: "t", usageMode: "snapshot",
      onAttemptAccounting: fact => facts.push(fact), onAccountingCoverage: value => coverage.push(value) })),
    code("prepared_provider_replaced"));
    assert.equal(sends, 0);
    assert.deepEqual(facts, []);
    assert.deepEqual(coverage, []);
  } finally { await router.shutdown(); await registry.dispose(); }
});
