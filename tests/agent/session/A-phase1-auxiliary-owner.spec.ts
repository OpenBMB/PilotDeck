import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createSessionAuxiliaryModelOwner } from "../../../src/agent/session/SessionAuxiliaryModelOwner.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { createRouterModelInvokerPort } from "../../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { createAuxiliaryAccountingConsumer } from "../../../src/agent/modules/llm/auxiliaryInvocationAccounting.js";
import { AgentSessionRuntimeBundle } from "../../../src/agent/session/AgentSessionRuntimeBundle.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import type { ModuleCallRequest } from "../../../src/agent/modules/protocol.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { createModelRuntime } from "../../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { createNativeRouterUsageObserver } from "../../../src/router/usage/RouterUsageObserver.js";
import { TokenStatsCollector } from "../../../src/router/stats/TokenStatsCollector.js";
import { createSessionMemoryModelBinding } from "../../../src/agent/session/SessionMemoryModelBinding.js";

const parent = { sessionId: "s", turnId: "t", runId: "r", operationId: "o" };
const child = { ...parent, invocationId: "auxiliary" };
const request = { provider: "p", model: "m", messages: [] };
function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { open, promise };
}
function config(cwd: string) {
  return { provider: "p", model: "m", cwd, permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd, canPrompt: false }) };
}
function hostAuxiliary(resources: ReturnType<AgentSessionRuntimeBundle["compose"]>, cwd: string, sessionId: string) {
  const builder = resources.sidecarModules.capability.runtimeContext.bindTurn({ config: config(cwd),
    input: { turn: { sessionId, turnId: parent.turnId, messages: [] },
      execution: { identity: { runId: parent.runId, operationId: parent.operationId } } },
    checkpoint: new HostToolCheckpoint({}),
  });
  const execution = builder.executionContext({ runId: "remote", operationId: "remote" } as ModuleCallRequest);
  return builder.toolRuntimeContext({ ...parent, sessionId: "forged", model: "remote" }, undefined, false, execution).model!;
}
async function collect(stream: AsyncIterable<unknown>) {
  const events: unknown[] = [];
  for await (const event of stream) events.push(event);
  return events;
}
function fixture(phase?: "stream" | "record" | "consumer") {
  const recorder = new AgentSessionEventRecorder(new InMemoryTranscriptWriter());
  const entered = gate(), release = gate();
  let sends = 0, consumed = 0;
  let seen: ModelExecutionContext | undefined;
  const wait = async () => { entered.open(); await release.promise; };
  const settlementPort = {
    async record(...args: Parameters<typeof recorder.recordModelInvocationSettlement>) {
      if (phase === "record") await wait();
      await recorder.recordModelInvocationSettlement(...args);
    }, query: recorder.queryModelInvocationSettlement.bind(recorder),
  };
  const port = withInvocationAccounting({
    preparedUsageModes: ["snapshot", "delta"],
    async prepare(input) { seen = input.context; return { request: input.request, provider: "p", model: "m" }; },
    async *stream() {
      sends++;
      if (phase === "stream") await wait();
      yield { type: "message_end" as const, finishReason: "stop" as const };
    },
    async settleInvocation(input) { return { invocationId: input.context.invocationId!, coverage: "attempts" as const, attempts: [], knownCostUsd: 0 }; },
  }, undefined, settlementPort);
  const owner = createSessionAuxiliaryModelOwner({ sessionId: "s", modelPort: port, settlementPort,
    resolveConsumer: () => async () => { if (phase === "consumer") await wait(); consumed++; },
  });
  return { owner, port, recorder, settlementPort, entered, release, counts: () => ({ sends, consumed }), seen: () => seen! };
}

test("auxiliary owner rejects missing capabilities and foreign parents before prepare", () => {
  const f = fixture();
  assert.throws(() => f.owner.bind({ ...parent, sessionId: "other" }), /original session/);
  assert.throws(() => f.owner.bind({ ...parent, operationId: undefined }), /original session/);
  const unavailable = createSessionAuxiliaryModelOwner({ sessionId: "s", modelPort: f.port,
    settlementPort: f.settlementPort, resolveConsumer: () => undefined });
  assert.throws(() => unavailable.bind(parent), /strict consumer/);
  assert.deepEqual(f.counts(), { sends: 0, consumed: 0 });
});

test("auxiliary binding fixes parent, prepared and child identity and confirms before consuming", async () => {
  const f = fixture();
  const original = { ...parent };
  const binding = f.owner.bind(original);
  original.turnId = "mutated";
  const port = binding.modelPort;
  assert.deepEqual(port.preparedUsageModes, ["snapshot", "delta"]);
  await assert.rejects(port.prepare({ request, context: { ...child, turnId: "foreign" } }), /another parent/);
  const prepared = await port.prepare({ request, context: child });
  await assert.rejects(async () => port.consumeAccounting!({ invocationId: child.invocationId, coverage: "attempts", attempts: [], knownCostUsd: 0 }, child), /not confirmed/);
  assert.throws(() => port.stream({ prepared: structuredClone(prepared), context: child }), /another binding/);
  for await (const _event of port.stream({ prepared, context: child })) {}
  const accounting = await port.settleInvocation!({ prepared, context: child });
  assert.ok(accounting);
  await assert.rejects(async () => port.consumeAccounting!({ ...accounting, knownCostUsd: 1 }, child), /not confirmed/);
  await port.consumeAccounting!(accounting, child);
  assert.deepEqual(f.counts(), { sends: 1, consumed: 1 });
  await assert.rejects(port.queryInvocationAccounting!({ ...child, invocationId: "other" }), /one independent/);
  binding.dispose();
  await assert.rejects(port.queryInvocationAccounting!(child), /finished/);
  await f.owner.dispose();
});

test("a bound auxiliary call cancelled before prepare sends nothing and releases", async () => {
  const f = fixture();
  const controller = new AbortController();
  const binding = f.owner.bind({ ...parent, abortSignal: controller.signal });
  const reason = new Error("original cancellation");
  controller.abort(reason);
  try {
    await assert.rejects(binding.modelPort.prepare({ request, context: child }), error => error === reason);
    assert.deepEqual(f.counts(), { sends: 0, consumed: 0 });
  } finally { binding.dispose(); await f.owner.dispose(); }
});

for (const phase of ["stream", "record", "consumer"] as const) {
  test(`auxiliary retirement waits for admitted ${phase} and preserves original settlement`, async () => {
    const f = fixture(phase);
    const binding = f.owner.bind(parent);
    const port = binding.modelPort;
    const running = (async () => {
      try {
        const prepared = await port.prepare({ request, context: child });
        try {
          for await (const _event of port.stream({ prepared, context: child })) {}
        } finally {
          const accounting = await port.settleInvocation!({ prepared, context: child });
          assert.ok(accounting);
          await port.consumeAccounting!(accounting, child);
        }
      } finally { binding.dispose(); }
    })();
    const outcome = running.then(() => undefined, error => error);
    await f.entered.promise;
    let closed = false;
    const closing = f.owner.dispose().then(() => { closed = true; });
    assert.equal(f.owner.dispose(), f.owner.dispose());
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    assert.equal(f.seen().abortSignal?.aborted, true);
    assert.throws(() => f.owner.bind(parent), /retired/);
    f.release.open();
    assert.equal(await outcome, phase === "stream" ? "auxiliary_model_owner_disposed" : undefined);
    await closing;
    assert.equal(closed, true);
    assert.deepEqual(f.counts(), { sends: 1, consumed: 1 });
    assert.equal((await f.recorder.queryModelInvocationSettlement(child)).state, "settled");
  });
}

test("two auxiliary owners use their original native session storage and strict consumers through cold reopen", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-auxiliary-owner-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  let sends = 0;
  for (const sessionId of ["one", "two"]) {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.restore();
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    const settlementPort = { record: recorder.recordModelInvocationSettlement.bind(recorder), query: recorder.queryModelInvocationSettlement.bind(recorder) };
    const modelPort = createRouterModelInvokerPort({
      async decide() { throw new Error("Explicit auxiliary model must not route again"); },
      async *stream() { throw new Error("Legacy direct stream must not be used"); },
      async *execute(_decision, _request, context) {
        sends++;
        yield { type: "text_delta", text: sessionId };
        yield { type: "message_end", finishReason: "stop" };
        context.onAccountingCoverage?.("attempts");
        context.onAttemptAccounting?.({ attemptId: `attempt-${sessionId}`, provider: "p", model: "m", status: "completed",
          usage: { inputTokens: 3, outputTokens: 1, nativeCost: 0.25 }, usageSource: "provider", costUsd: 0.25, costSource: "provider_reported" });
      },
    }, { settlementPort });
    const owner = createSessionAuxiliaryModelOwner({ sessionId, modelPort, settlementPort,
      resolveConsumer: () => {
        const observation = RuntimeObservation.current();
        return observation?.hasDeliveryConsumer() ? createAuxiliaryAccountingConsumer(() => observation) : undefined;
      },
    });
    const execution = { ...parent, sessionId };
    const childExecution = { ...execution, invocationId: `child-${sessionId}`, modelOverride: { provider: "p", model: "m" } };
    const delivered: string[] = [];
    const observation = new RuntimeObservation(execution, { emit() {}, deliver(record) { delivered.push(record.name); } });
    try {
      await observation.run(async () => {
        const binding = owner.bind(execution);
        try {
          const port = binding.modelPort;
          const prepared = await port.prepare({ request, context: childExecution });
          for await (const _event of port.stream({ prepared, context: childExecution })) {}
          const accounting = await port.settleInvocation!({ prepared, context: childExecution });
          assert.ok(accounting);
          assert.equal(accounting.knownCostUsd, 0.25);
          await port.consumeAccounting!(accounting, childExecution);
        } finally { binding.dispose(); }
      });
      const entries = (await storage.persistence.load()).entries;
      assert.equal(entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
      assert.equal(entries.some(entry => entry.type === "model_request"), false);
      assert.deepEqual(delivered, ["model.auxiliary.completed"]);
    } finally { await owner.dispose(); await storage.dispose(); }
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    try {
      await cold.restore();
      const identity = { ...execution, invocationId: childExecution.invocationId };
      const confirmed = await cold.transcript.queryInvocationAccounting!(identity);
      assert.equal(confirmed.state, "settled");
      if (confirmed.state === "settled") assert.equal(confirmed.accounting.knownCostUsd, 0.25);
      assert.equal((await cold.transcript.queryInvocationAccounting!({ ...identity, sessionId: "foreign" })).state, "unknown");
    } finally { await cold.dispose(); }
  }
  assert.equal(sends, 2);
});

test("bundle host auxiliary uses native model accounting and each original cold owner", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-bundle-auxiliary-native-"));
  let sends = 0;
  const model = createModelRuntime(parseModelConfig({ providers: { p: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
    models: { m: { capabilities: { supportsStreaming: true } } },
  } } }), { fetch: async () => {
    sends++;
    return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "result" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4, cost: 0.25 } }), {
      headers: { "content-type": "application/json" },
    });
  } });
  const statsConfig = { enabled: true, filePath: join(root, "stats", "stats.jsonl") };
  const router = createRouterRuntime({ enabled: true, stats: statsConfig,
    scenarios: { default: { id: "p/m", provider: "p", model: "m" } },
  }, { modelInvoker: model, usageObserver: createNativeRouterUsageObserver({ statsConfig }) });
  t.after(async () => { await router.shutdown(); await rm(root, { recursive: true, force: true }); });
  for (const sessionId of ["native-one", "native-two"]) {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.restore();
    const resources = new AgentSessionRuntimeBundle({ sessionId, storage, config: config(root),
      dependencies: { tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) }, router },
    }).compose();
    const delivered: string[] = [];
    const observation = new RuntimeObservation({ ...parent, sessionId }, { emit() {}, deliver(record) { delivered.push(record.name); } });
    let identity!: typeof child;
    let original!: Awaited<ReturnType<NonNullable<typeof storage.transcript.queryInvocationAccounting>>>;
    try {
      const auxiliary = hostAuxiliary(resources, root, sessionId);
      const unused = auxiliary.stream(request)[Symbol.asyncIterator]();
      await unused.return?.();
      assert.equal(sends, sessionId === "native-one" ? 0 : 1);
      await assert.rejects(collect(auxiliary.stream(request)), /strict consumer/);
      await observation.run(() => collect(auxiliary.stream({ ...request, stream: false })));
      const entries = (await storage.persistence.load()).entries;
      const settlements = entries.filter(entry => entry.type === "model_invocation_settled");
      assert.equal(settlements.length, 1);
      assert.equal(entries.some(entry => entry.type === "model_request"), false);
      const entry = settlements[0]!;
      identity = { sessionId, turnId: entry.turnId, runId: entry.runId, operationId: entry.operationId, invocationId: entry.invocationId };
      assert.deepEqual({ ...identity, invocationId: undefined }, { ...parent, sessionId, invocationId: undefined });
      assert.equal(entry.accounting.knownCostUsd, 0.25);
      assert.equal(entry.accounting.attempts.length, 1);
      original = await storage.transcript.queryInvocationAccounting!(identity);
      const rows = router.stats.sessionSnapshot!(sessionId)!.requestLog;
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.invocationId, identity.invocationId);
      assert.equal(rows[0]!.attemptId, entry.accounting.attempts[0]!.attemptId);
      assert.equal(rows[0]!.cost?.total, 0.25);
      assert.deepEqual(delivered, ["model.auxiliary.completed"]);
    } finally { await resources.dispose(); }
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    try {
      await cold.restore();
      assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), original);
      assert.equal((await cold.transcript.queryInvocationAccounting!({ ...identity, sessionId: "foreign" })).state, "unknown");
    } finally { await cold.dispose(); }
  }
  await router.shutdown();
  const coldStats = new TokenStatsCollector(statsConfig);
  try {
    for (const sessionId of ["native-one", "native-two"]) assert.equal(coldStats.sessionSnapshot(sessionId)!.aggregate.totalCost, 0.25);
  } finally { coldStats.dispose(); }
  assert.equal(sends, 2);
});

for (const phase of ["stream", "record", "consumer"] as const) {
  test(`bundle auxiliary disposal waits for original ${phase} before closing storage`, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-bundle-auxiliary-drain-"));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
    await storage.restore();
    const entered = gate(), release = gate();
    const wait = async () => { entered.open(); await release.promise; };
    const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
    storage.transcript.recordSessionEvent = async (...args) => {
      if (phase === "record" && args[2].type === "model_invocation_settled") await wait();
      await record(...args);
    };
    let closed = false, sends = 0, consumed = 0;
    let signal: AbortSignal | undefined;
    const dispose = storage.dispose.bind(storage);
    storage.dispose = async () => { closed = true; await dispose(); };
    const resources = new AgentSessionRuntimeBundle({ sessionId: "s", storage, config: config(root),
      dependencies: { tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) }, router: {
        async decide() { throw new Error("Auxiliary must use its explicit model"); },
        async *stream() { throw new Error("Direct router stream bypass"); },
        async *execute(_decision, _request, context) {
          sends++; signal = context.abortSignal;
          try { if (phase === "stream") await wait(); yield { type: "text_delta", text: "result" }; }
          finally {
            context.onAccountingCoverage?.("attempts");
            context.onAttemptAccounting?.({ attemptId: "attempt", provider: "p", model: "m", status: "completed",
              usage: { inputTokens: 3, outputTokens: 1 }, usageSource: "provider", costUsd: 0.25, costSource: "provider_reported" });
          }
        },
      } },
    }).compose();
    t.after(async () => { release.open(); await resources.dispose(); await rm(root, { recursive: true, force: true }); });
    const observation = new RuntimeObservation(parent, { emit() {}, async deliver() {
      if (phase === "consumer") await wait(); consumed++;
    } });
    const auxiliary = hostAuxiliary(resources, root, "s");
    const running = observation.run(() => collect(auxiliary.stream(request))).then(() => undefined, error => error);
    await entered.promise;
    let finished = false;
    const closing = resources.dispose().then(() => { finished = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false); assert.equal(finished, false);
    assert.equal(signal?.aborted, true);
    await assert.rejects(observation.run(() => collect(auxiliary.stream(request))), /retired/);
    release.open();
    assert.equal(await running, phase === "stream" ? "auxiliary_model_owner_disposed" : undefined);
    await closing;
    assert.equal(closed, true);
    assert.equal(sends, 1); assert.equal(consumed, 1);
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
    try {
      await cold.restore();
      assert.equal((await cold.persistence.load()).entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
    } finally { await cold.dispose(); }
  });
}

test("compose rollback closes native storage after constructing an auxiliary owner", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-bundle-auxiliary-rollback-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s" });
  await storage.restore();
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const memoryModelBinding = createSessionMemoryModelBinding();
  memoryModelBinding.bind({ modelPort: {
    async prepare(input) { return { request: input.request, provider: "p", model: "m" }; },
    async *stream() {},
  } });
  let rollback: Promise<void> | undefined;
  const bundle = new AgentSessionRuntimeBundle({ sessionId: "s", storage, config: config(root),
    dependencies: { router: {} as never, tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) }, memoryModelBinding },
  });
  assert.throws(() => bundle.compose(pending => { rollback = pending; }), /already bound/);
  assert.ok(rollback);
  await rollback;
  assert.equal(storage.persistenceBinding.active, false);
  assert.equal(storage.projectionCheckpointBinding.active, false);
});

test("bundle preserves explicit external auxiliary and rejects supplied models without native ownership", async () => {
  for (const external of [false, true]) {
    let sends = 0;
    const supplied: ModelInvokerPort = {
      async prepare(input) { return { request: input.request, provider: "p", model: "m" }; },
      async *stream() { sends++; },
    };
    const resources = new AgentSessionRuntimeBundle({ sessionId: "s", config: config(process.cwd()),
      dependencies: { router: {} as never, tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) },
        ports: { model: supplied, ...(external ? { auxiliaryModel: { async *stream() { sends++; } } } : {}) },
      },
    }).compose();
    try {
      const auxiliary = hostAuxiliary(resources, process.cwd(), "s");
      if (external) await collect(auxiliary.stream(request));
      else await assert.rejects(collect(auxiliary.stream(request)), { code: "AUXILIARY_MODEL_OWNER_UNAVAILABLE" });
      assert.equal(sends, external ? 1 : 0);
    } finally { await resources.dispose(); }
  }
});
