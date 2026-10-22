import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSessionJudgeAccountingBinding } from "../../../src/agent/session/SessionJudgeAccountingBinding.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { ModelExecutionContext } from "../../../src/agent/modules/protocol.js";
import type { ModelInvocationAccounting } from "../../../src/model/protocol/accounting.js";
import { AgentSessionRuntimeBundle } from "../../../src/agent/session/AgentSessionRuntimeBundle.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { JudgeAccountingOwner, JudgeAccountingResolver } from "../../../src/router/provider/JudgeAccountingScope.js";
import { createPreparedJudgeInvoker } from "../../../src/cli/ProjectModelRuntimeBundle.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { createNativeRouterUsageObserver } from "../../../src/router/usage/RouterUsageObserver.js";
import { createModelRuntime } from "../../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { TokenStatsCollector } from "../../../src/router/stats/TokenStatsCollector.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function fixture(t: TestContext, sessionId = "session") {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-judge-owner-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  await storage.restore();
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const recorder = new AgentSessionEventRecorder(storage.transcript);
  const parent = { sessionId, turnId: "turn", runId: "run", operationId: "operation", invocationId: "main" };
  const child = { ...parent, invocationId: "judge" };
  let beforeRecord = async () => {};
  let beforeConsume = async () => {};
  let consumed = 0;
  const binding = createSessionJudgeAccountingBinding({ sessionId,
    settlementPort: {
      async record(identity, accounting) { await beforeRecord(); await recorder.recordModelInvocationSettlement(identity, accounting); },
      query: identity => recorder.queryModelInvocationSettlement(identity),
    },
    resolveConsumer: () => async () => { await beforeConsume(); consumed++; },
  });
  const accounting: ModelInvocationAccounting = { invocationId: child.invocationId, coverage: "attempts", attempts: [], knownCostUsd: 0 };
  return { root, storage, recorder, binding, parent, child, accounting,
    get consumed() { return consumed; },
    record: (callback: typeof beforeRecord) => { beforeRecord = callback; },
    consume: (callback: typeof beforeConsume) => { beforeConsume = callback; },
  };
}

test("judge owners isolate two sessions and cold query each original child without sending", async t => {
  const first = await fixture(t, "first");
  const second = await fixture(t, "second");
  for (const f of [first, second]) {
    await f.binding.run(f.parent, async resolve => {
      const scope = resolve(f.child);
      await scope.settlementPort.record(f.child, f.accounting);
      await scope.settlementPort.record(f.child, structuredClone(f.accounting));
      await assert.rejects(scope.settlementPort.record(f.child, { ...f.accounting, knownCostUsd: 1 }));
      await assert.rejects(async () => scope.consumeAccounting({ ...f.accounting, knownCostUsd: 1 }, f.child), /not confirmed/);
      await scope.consumeAccounting(f.accounting, f.child);
    });
    assert.equal(f.consumed, 1);
    const entries = (await f.storage.persistence.load()).entries;
    assert.equal(entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
    assert.deepEqual(await f.recorder.queryModelInvocationSettlement(f.child), { state: "settled", accounting: f.accounting });
    const foreign = { ...f.child, sessionId: f === first ? "second" : "first" };
    assert.equal((await f.recorder.queryModelInvocationSettlement(foreign)).state, "unknown");
    await f.binding.dispose();
    await f.storage.dispose();
    const cold = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: f.parent.sessionId });
    try {
      await cold.restore();
      assert.deepEqual(await cold.transcript.queryInvocationAccounting!(f.child), { state: "settled", accounting: f.accounting });
    } finally { await cold.dispose(); }
  }
});

test("foreign, expired and unconfirmed judge scopes reject before child work", async t => {
  const f = await fixture(t);
  let sends = 0;
  let expired!: (child: ModelExecutionContext) => unknown;
  await assert.rejects(f.binding.run({ ...f.parent, sessionId: "foreign" }, async () => { sends++; }), /another session/);
  await f.binding.run(f.parent, async resolve => {
    expired = resolve;
    for (const key of ["sessionId", "turnId", "runId", "operationId"] as const) {
      assert.throws(() => { resolve({ ...f.child, [key]: "foreign" }); sends++; }, /another parent/);
    }
    assert.throws(() => resolve({ ...f.child, invocationId: f.parent.invocationId }), /independent/);
    const scope = resolve(f.child);
    await assert.rejects(async () => scope.consumeAccounting(f.accounting, f.child), /not confirmed/);
    await assert.rejects(scope.settlementPort.record({ ...f.child, invocationId: "other" }, f.accounting), /does not match/);
  });
  assert.throws(() => { expired(f.child); sends++; }, /finished/);
  await f.binding.dispose();
  await assert.rejects(f.binding.run(f.parent, async () => { sends++; }), /retired/);
  assert.equal(sends, 0);
  assert.equal(f.consumed, 0);
});

for (const phase of ["stream", "record", "consumer"] as const) {
  test(`judge disposal waits for ${phase} before releasing its original writer`, async t => {
    const f = await fixture(t);
    const entered = gate();
    const release = gate();
    const wait = async () => { entered.resolve(); await release.promise; };
    if (phase === "record") f.record(wait);
    if (phase === "consumer") f.consume(wait);
    let scope!: JudgeAccountingOwner;
    const pending = f.binding.run(f.parent, async resolve => {
      scope = resolve(f.child);
      if (phase === "stream") await wait();
      await scope.settlementPort.record(f.child, f.accounting);
      await scope.consumeAccounting(f.accounting, f.child);
    });
    await entered.promise;
    let released = false;
    const closing = f.binding.dispose().then(async () => { await f.storage.dispose(); released = true; });
    assert.equal(f.binding.dispose(), f.binding.dispose());
    await new Promise<void>(done => setImmediate(done));
    assert.equal(released, false);
    await assert.rejects(f.binding.run(f.parent, async () => {}), /retired/);
    assert.ok(await f.storage.persistence.load());
    release.resolve();
    await pending;
    await closing;
    assert.equal(released, true);
    assert.equal(f.consumed, 1);
    await assert.rejects(scope.settlementPort.query(f.child), /finished/);
  });
}

test("judge consumer preserves the original failure after matching settlement", async t => {
  const f = await fixture(t);
  const failure = new Error("consumer failed");
  f.consume(async () => { throw failure; });
  await assert.rejects(f.binding.run(f.parent, async resolve => {
    const scope = resolve(f.child);
    await scope.settlementPort.record(f.child, f.accounting);
    await scope.consumeAccounting(f.accounting, f.child);
  }), error => error === failure);
  assert.equal((await f.recorder.queryModelInvocationSettlement(f.child)).state, "settled");
});

test("admitted cancelled child still confirms its original accounting before disposal", async t => {
  const f = await fixture(t);
  const controller = new AbortController();
  await f.binding.run({ ...f.parent, abortSignal: controller.signal }, async resolve => {
    const child = { ...f.child, abortSignal: controller.signal };
    const scope = resolve(child);
    controller.abort(new Error("original cancellation"));
    f.binding.dispose();
    assert.throws(() => resolve({ ...child, invocationId: "late" }), /no longer admits/);
    await scope.settlementPort.record(child, f.accounting);
    await scope.consumeAccounting(f.accounting, child);
    assert.equal(f.consumed, 1);
  });
  await f.binding.dispose();
  assert.equal((await f.recorder.queryModelInvocationSettlement(f.child)).state, "settled");
});

test("session bundle binds its actual recorder per prepare and preserves usage negotiation without default selection", async () => {
  const saved: JudgeAccountingResolver[] = [];
  const facts: string[] = [];
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "bundle-judge",
    config: { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default", canPrompt: false }) },
    dependencies: { tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) }, router: {
      async decide(input) {
        assert.ok(input.resolveJudgeAccounting);
        const child = { ...input.execution!, invocationId: "bundle-child" };
        const owner = input.resolveJudgeAccounting(child);
        saved.push(input.resolveJudgeAccounting);
        const accounting: ModelInvocationAccounting = { invocationId: child.invocationId, coverage: "attempts", attempts: [], knownCostUsd: 0 };
        await owner.settlementPort.record({ ...child, operationId: child.operationId! }, accounting);
        await owner.consumeAccounting(accounting, child);
        return { provider: "p", model: "m", scenarioType: "default", isSubagent: false, orchestrating: false, resolvedFrom: "scenario", mutations: {} };
      },
      async *execute() {}, async *stream() {},
    } },
  }).compose();
  try {
    const port = resources.dependencies.ports!.model!;
    assert.deepEqual(port.preparedUsageModes, ["snapshot", "delta"]);
    assert.equal(port.usageMode, undefined);
    const context = { sessionId: "bundle-judge", turnId: "t", runId: "r", operationId: "o", invocationId: "main" };
    const input = { request: { provider: "p", model: "m", messages: [] }, context };
    await assert.rejects(port.prepare(input), /strict observation consumer/);
    const emitOnly = new RuntimeObservation(context, { emit() {} });
    await assert.rejects(emitOnly.run(() => port.prepare(input)), /strict observation consumer/);
    assert.equal(saved.length, 0);
    const observation = new RuntimeObservation(context, { emit() {}, deliver(record) { facts.push(record.name); } });
    const prepared = await observation.run(() => port.prepare(input));
    assert.equal(prepared.usageMode, undefined);
    assert.deepEqual(facts, ["model.auxiliary.completed"]);
    assert.throws(() => saved[0]!({ ...context, invocationId: "late" }), /finished|expired/);
    assert.equal((await resources.eventRecorder.queryModelInvocationSettlement({ ...context, invocationId: "bundle-child" })).state, "settled");
  } finally { await resources.dispose(); }
});

test("selected plain and durable wrappers forward each prepare's allowed modes unchanged", async () => {
  const calls: unknown[] = [];
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "usage-wrapper", config: { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default", canPrompt: false }) },
    dependencies: { router: {} as never, tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) }, ports: { model: {
      preparedUsageModes: ["snapshot", "delta"],
      async prepare(input) {
        calls.push(input.usageModes);
        return { request: input.request, provider: "p", model: "m", ...(input.usageModes?.length ? { usageMode: input.usageModes[0] } : {}) };
      }, async *stream() {},
    } } },
  }).compose();
  try {
    const port = resources.dependencies.ports!.model!;
    const context = { sessionId: "usage-wrapper", turnId: "t", runId: "r" };
    const request = { provider: "p", model: "m", messages: [] };
    const allowed = ["delta"] as const;
    assert.deepEqual(port.preparedUsageModes, ["snapshot", "delta"]);
    assert.equal((await port.prepare({ request, context, usageModes: allowed })).usageMode, "delta");
    assert.equal((await port.prepare({ request, context })).usageMode, undefined);
    assert.equal((await port.prepare({ request, context, usageModes: [] })).usageMode, undefined);
    assert.equal(calls[0], allowed);
    assert.deepEqual(calls.slice(1), [undefined, []]);
  } finally { await resources.dispose(); }
});

for (const phase of ["stream", "record", "consumer"] as const) {
  test(`actual bundle disposal retains native writer through judge ${phase}`, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-judge-bundle-"));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "bundle" });
    await storage.restore();
    const entered = gate();
    const release = gate();
    t.after(async () => { release.resolve(); await storage.dispose(); await rm(root, { recursive: true, force: true }); });
    const wait = async () => { entered.resolve(); await release.promise; };
    const originalRecord = storage.transcript.recordSessionEvent.bind(storage.transcript);
    storage.transcript.recordSessionEvent = async (...args) => {
      if (phase === "record" && args[2].type === "model_invocation_settled") await wait();
      await originalRecord(...args);
    };
    let storageClosed = false;
    const originalDispose = storage.dispose.bind(storage);
    storage.dispose = async () => { storageClosed = true; await originalDispose(); };
    const resources = new AgentSessionRuntimeBundle({ sessionId: "bundle", storage,
      config: { provider: "p", model: "m", cwd: root, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: root, mode: "default", canPrompt: false }) },
      dependencies: { tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) }, router: {
        async decide(input) {
          const child = { ...input.execution!, operationId: input.execution!.operationId!, invocationId: "child" };
          const scope = input.resolveJudgeAccounting!(child);
          if (phase === "stream") await wait();
          const accounting: ModelInvocationAccounting = { invocationId: "child", attempts: [], coverage: "attempts", knownCostUsd: 0 };
          await scope.settlementPort.record(child, accounting);
          await scope.consumeAccounting(accounting, child);
          return { provider: "p", model: "m", scenarioType: "default", isSubagent: false, orchestrating: false, resolvedFrom: "scenario", mutations: {} };
        }, async *execute() {}, async *stream() {},
      } },
    }).compose();
    const context = { sessionId: "bundle", turnId: "t", runId: "r", operationId: "o", invocationId: "main" };
    const observation = new RuntimeObservation(context, { emit() {}, async deliver() { if (phase === "consumer") await wait(); } });
    const port = resources.dependencies.ports!.model!;
    const input = { request: { provider: "p", model: "m", messages: [] }, context };
    const preparing = observation.run(() => port.prepare(input));
    await entered.promise;
    const closing = resources.dispose();
    await new Promise<void>(done => setImmediate(done));
    assert.equal(storageClosed, false);
    await assert.rejects(observation.run(() => port.prepare(input)), /retired/);
    release.resolve();
    await preparing;
    await closing;
    assert.equal(storageClosed, true);
  });
}

test("native judge joins bundle, classifier, scoped sender, original collector and cold session owner", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-judge-native-"));
  let sends = 0;
  const config = parseModelConfig({ providers: { p: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
    models: { m: { capabilities: { supportsStreaming: true } } },
  } } });
  const model = createModelRuntime(config, { fetch: async () => {
    sends++;
    return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "<tier>simple</tier>" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: 0.25 } }), {
      headers: { "content-type": "application/json" },
    });
  } });
  const statsConfig = { enabled: true, filePath: join(root, "stats", "stats.jsonl") };
  const observer = createNativeRouterUsageObserver({ statsConfig });
  const router = createRouterRuntime({ enabled: true, stats: statsConfig,
    scenarios: { default: { id: "p/m", provider: "p", model: "m" } },
    tokenSaver: { enabled: true, judgeTimeoutMs: 5000, judge: { id: "p/m", provider: "p", model: "m" },
      defaultTier: "simple", tiers: { simple: { model: { id: "p/m", provider: "p", model: "m" } } } },
  }, { modelInvoker: model, usageObserver: observer, judgeInvoker: createPreparedJudgeInvoker(model) });
  t.after(async () => { await router.shutdown(); await rm(root, { recursive: true, force: true }); });
  for (const sessionId of ["native-one", "native-two"]) {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.restore();
    const resources = new AgentSessionRuntimeBundle({ sessionId, storage,
      config: { provider: "p", model: "m", cwd: root, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: root, mode: "default", canPrompt: false }) },
      dependencies: { tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) }, router },
    }).compose();
    const delivered: string[] = [];
    const context = { sessionId, turnId: "t", runId: "r", operationId: "o", invocationId: "parent" };
    const observation = new RuntimeObservation(context, { emit() {}, deliver(record) { delivered.push(record.name); } });
    let identity!: typeof context;
    let accounting!: ModelInvocationAccounting;
    try {
      const request = { provider: "p", model: "m", messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "Classify this request" }] }] };
      await observation.run(() => resources.dependencies.ports!.model!.prepare({ request, context }));
      const settlements = (await storage.persistence.load()).entries.filter(entry => entry.type === "model_invocation_settled");
      assert.equal(settlements.length, 1);
      const entry = settlements[0]!;
      identity = { sessionId, turnId: entry.turnId, runId: entry.runId, operationId: entry.operationId, invocationId: entry.invocationId };
      accounting = entry.accounting;
      assert.notEqual(identity.invocationId, context.invocationId);
      assert.deepEqual({ ...identity, invocationId: context.invocationId }, context);
      assert.equal(accounting.coverage, "attempts");
      assert.equal(accounting.knownCostUsd, 0.25);
      assert.equal(accounting.attempts.length, 1);
      const rows = router.stats.sessionSnapshot!(sessionId)!.requestLog;
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.invocationId, identity.invocationId);
      assert.equal(rows[0]!.attemptId, accounting.attempts[0]!.attemptId);
      assert.equal(rows[0]!.cost?.total, 0.25);
      assert.equal(rows[0]!.costSource, "provider_reported");
      assert.deepEqual(delivered, ["model.auxiliary.completed"]);
    } finally { await resources.dispose(); }
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    try {
      await cold.restore();
      assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), { state: "settled", accounting });
      assert.deepEqual(await cold.transcript.queryInvocationAccounting!({ ...identity, sessionId: "foreign" }), { state: "unknown" });
    } finally { await cold.dispose(); }
  }
  await router.shutdown();
  const coldStats = new TokenStatsCollector(statsConfig);
  try {
    for (const sessionId of ["native-one", "native-two"]) assert.equal(coldStats.sessionSnapshot(sessionId)!.aggregate.totalCost, 0.25);
  } finally { coldStats.dispose(); }
  assert.equal(sends, 2);
});
