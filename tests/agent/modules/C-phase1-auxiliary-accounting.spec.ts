import assert from "node:assert/strict";
import test from "node:test";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../../src/model/index.js";
import { createModelRuntime } from "../../../src/model/index.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { invocationAccounting } from "../../../src/model/protocol/accounting.js";
import { createAuxiliaryAccountingConsumer } from "../../../src/agent/modules/llm/auxiliaryInvocationAccounting.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createCompactionModelInvokerAdapter } from "../../../src/agent/modules/llm/compactionModelInvokerAdapter.js";
import { createRouterModelInvokerPort, type RouterModelInvokerAdapterOptions } from "../../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createHostModelInvokerPort, type HostModelInvokerPortOptions } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { ObservationBuffer } from "../../../src/agent/runtime/observation/ObservationBuffer.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../../src/router/stats/TokenStatsCollector.js";

const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [] };
const context: ModelExecutionContext = {
  sessionId: "session", turnId: "turn", runId: "run", operationId: "operation", invocationId: "invocation",
  runtimeCorrelation: { traceId: "original-trace", spanId: "original-span", sessionId: "stale", operationId: "stale" },
};
const bill = () => invocationAccounting(context.invocationId!, [{
  attemptId: "send", provider: "p", model: "m", status: "failed", usageSource: "unknown", costSource: "unknown",
}]);
function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
async function drain(stream: AsyncIterable<CanonicalModelEvent>) { for await (const _event of stream) {} }

test("auxiliary consumer validates all five original identities before resolving a sink", async () => {
  let resolves = 0;
  const consume = createAuxiliaryAccountingConsumer(() => { resolves++; return undefined; });
  for (const field of ["sessionId", "turnId", "runId", "operationId", "invocationId"] as const) {
    for (const value of [undefined, "", "  "]) {
      await assert.rejects(Promise.resolve(consume(bill(), { ...context, [field]: value } as ModelExecutionContext)), {
        code: "AUXILIARY_ACCOUNTING_CONTEXT_REQUIRED",
      });
    }
  }
  await assert.rejects(Promise.resolve(consume({ ...bill(), invocationId: "different" }, context)), {
    code: "AUXILIARY_ACCOUNTING_IDENTITY_MISMATCH",
  });
  assert.equal(resolves, 0);
});

test("auxiliary delivery uses the real Buffer and preserves unknown accounting and original correlation", async () => {
  const buffer = new ObservationBuffer(4);
  const observation = new RuntimeObservation({ traceId: "ambient-trace", spanId: "ambient-span", runId: "stale" }, buffer);
  const accounting = bill();
  const before = structuredClone(accounting);
  const consume = createAuxiliaryAccountingConsumer(() => observation);
  await consume(accounting, context);
  const [record] = buffer.snapshot().records;
  assert.equal(record?.kind, "request");
  assert.equal(record?.name, "model.auxiliary.completed");
  assert.deepEqual(record?.data, { delivery: "process_local", durability: "unconfirmed", accounting: before });
  assert.deepEqual(record?.correlation, {
    traceId: "original-trace", spanId: "original-span", sessionId: context.sessionId, turnId: context.turnId,
    runId: context.runId, operationId: context.operationId, modelInvocationId: context.invocationId, logicalCallId: context.invocationId,
  });
  assert.deepEqual(accounting, before);
  accounting.attempts[0]!.costUsd = 9;
  assert.deepEqual(buffer.snapshot().records[0]?.data.accounting, before);
  await assert.rejects(Promise.resolve(consume(bill(), { ...context, invocationId: "manual-other" })), {
    code: "AUXILIARY_ACCOUNTING_IDENTITY_MISMATCH",
  });
});

test("auxiliary consumer rejects absent scope, legacy observation and missing sink capability", async () => {
  for (const observation of [undefined, new RuntimeObservation(), new RuntimeObservation({}, { emit() {} }),
    { correlation: context.runtimeCorrelation } as RuntimeObservation]) {
    await assert.rejects(Promise.resolve(createAuxiliaryAccountingConsumer(() => observation)(bill(), context)), {
      code: "AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE",
    });
  }
  assert.equal(RuntimeObservation.current(), undefined);
  await assert.rejects(Promise.resolve(createAuxiliaryAccountingConsumer(RuntimeObservation.current)(bill(), context)), {
    code: "AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE",
  });
});

test("auxiliary consumer resolves the original observation separately for each call", async () => {
  const first = new ObservationBuffer(2), second = new ObservationBuffer(2);
  let selected: RuntimeObservation | undefined = new RuntimeObservation({}, first);
  const consume = createAuxiliaryAccountingConsumer(() => selected);
  await consume(bill(), context);
  selected = new RuntimeObservation({}, second);
  await consume(bill(), { ...context, operationId: "manual-operation" });
  selected = undefined;
  await assert.rejects(Promise.resolve(consume(bill(), context)), { code: "AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE" });
  assert.equal(first.snapshot().records.length, 1);
  assert.equal(second.snapshot().records.length, 1);
  assert.equal(second.snapshot().records[0]?.correlation.operationId, "manual-operation");
});

test("auxiliary consumer awaits actual local acceptance and does not flush", async () => {
  const entered = gate(), accepted = gate();
  let completed = false;
  const observation = new RuntimeObservation({}, {
    emit() { assert.fail("strict delivery must not use best-effort emit"); },
    async deliver() { entered.release(); await accepted.promise; },
    async flush() { assert.fail("local acceptance must not imply flush or durability"); },
  });
  const running = Promise.resolve(createAuxiliaryAccountingConsumer(() => observation)(bill(), context))
    .then(() => { completed = true; });
  try { await entered.promise; assert.equal(completed, false); }
  finally { accepted.release(); await running; }
  assert.equal(completed, true);
});

for (const asynchronous of [false, true]) {
  test(`auxiliary delivery preserves the original ${asynchronous ? "async" : "sync"} failure object`, async () => {
    const failure = new Error("local acceptance failed");
    const observation = new RuntimeObservation({}, {
      emit() {}, deliver() { if (asynchronous) return Promise.reject(failure); throw failure; },
    });
    await assert.rejects(Promise.resolve(createAuxiliaryAccountingConsumer(() => observation)(bill(), context)), error => error === failure);
  });
}

test("auxiliary delivery propagates real buffer capacity rejection", async () => {
  const buffer = new ObservationBuffer(1);
  const consume = createAuxiliaryAccountingConsumer(() => new RuntimeObservation({}, buffer));
  await consume(bill(), context);
  await assert.rejects(Promise.resolve(consume(bill(), context)));
  assert.equal(buffer.snapshot().records.length, 1);
});

test("accounting wrapper binds even a prototype consumer and never auto-consumes main streams", async () => {
  let consumed = 0;
  class Delegate implements ModelInvokerPort {
    async prepare() { return { request, provider: "p", model: "m" }; }
    async *stream(): AsyncIterable<CanonicalModelEvent> { yield { type: "message_end", finishReason: "stop" }; }
    consumeAccounting() { assert.equal(this, delegate); consumed++; }
  }
  const delegate = new Delegate();
  const port = withInvocationAccounting(delegate);
  const prepared = await port.prepare({ request, context });
  await drain(port.stream({ prepared, context: { ...context } }));
  const accounting = (await port.settleInvocation!({ prepared, context }))!;
  assert.equal(consumed, 0);
  const consume = port.consumeAccounting!;
  await consume(accounting, context);
  assert.equal(consumed, 1);
  assert.equal(withInvocationAccounting({ prepare: delegate.prepare, stream: delegate.stream }).consumeAccounting, undefined);
});

test("failed compaction delivers original unknown accounting and retains the real consumer failure", async () => {
  const primary = new Error("provider result unknown"), delivery = new Error("sink rejected completion");
  let delivered: RuntimeRecord | undefined;
  const observation = new RuntimeObservation({}, {
    emit() {}, deliver(record) { delivered = record; throw delivery; },
  });
  const port = withInvocationAccounting({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    async *stream() { throw primary; },
    consumeAccounting: createAuxiliaryAccountingConsumer(() => observation),
  });
  const adapter = createCompactionModelInvokerAdapter(() => port, port.consumeAccounting!);
  await assert.rejects(drain(adapter.stream(request, undefined, context)), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, primary);
    assert.deepEqual(error.errors, [primary, delivery]);
    return true;
  });
  const accounting = delivered!.data.accounting as ReturnType<typeof invocationAccounting>;
  assert.equal(accounting.invocationId, delivered!.correlation.modelInvocationId);
  assert.equal(accounting.attempts[0]?.usageSource, "unknown");
  assert.equal(accounting.attempts[0]?.costSource, "unknown");
  assert.equal(accounting.attempts[0]?.costUsd, undefined);
});

test("router and host expose only supplied consumers and preserve receiver, wait and failure", async () => {
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, {
    modelRuntime: createModelRuntime(parseModelConfig({ providers: { p: { protocol: "openai", url: "https://example.test/v1", apiKey: "test", models: { m: {} } } } })),
  });
  try {
    assert.equal(createRouterModelInvokerPort(router).consumeAccounting, undefined);
    const callModule = async (): Promise<never> => assert.fail("local consumer must not invoke host module");
    assert.equal(createHostModelInvokerPort(callModule).consumeAccounting, undefined);
    for (const adapter of ["router", "host"] as const) {
      const entered = gate(), accepted = gate();
      const failure = new Error(`${adapter} consumer failed`);
      const options: RouterModelInvokerAdapterOptions & HostModelInvokerPortOptions = {
        async consumeAccounting(accounting, execution) {
          assert.equal(this, options);
          assert.equal(accounting.invocationId, execution.invocationId);
          entered.release(); await accepted.promise; throw failure;
        },
      };
      const port = adapter === "router" ? createRouterModelInvokerPort(router, options) : createHostModelInvokerPort(callModule, options);
      const consume = port.consumeAccounting!;
      let completed = false;
      const running = assert.rejects(Promise.resolve(consume(bill(), context)), error => error === failure)
        .then(() => { completed = true; });
      try { await entered.promise; assert.equal(completed, false); }
      finally { accepted.release(); await running; }
    }
  } finally { await router.shutdown(); }
});

test("native Router compaction settles once then awaits the real auxiliary consumer without repeating M13", async () => {
  let sends = 0;
  const stats: RouterStatsRecord[] = [], delivered: RuntimeRecord[] = [];
  const entered = gate(), accepted = gate();
  const model = createModelRuntime(parseModelConfig({ providers: { p: { protocol: "openai", url: "https://example.test/v1",
    apiKey: "test", models: { m: {} } } } }), { fetch: async () => {
    sends++;
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "summary" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 5, completion_tokens: 2, cost: 0.04 } })}\n\ndata: [DONE]\n\n`,
    { headers: { "content-type": "text/event-stream" } });
  } });
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, { modelRuntime: model, usageObserver: {
    stats: new TokenStatsCollector({ enabled: false }), getSessionUsage: () => undefined, observeSessionUsage() {},
    observeRequest(record) { stats.push(record); }, async dispose() {},
  } });
  const observation = new RuntimeObservation({}, {
    emit() { assert.fail("no main-step recorder or best-effort event should be used"); },
    async deliver(record) { delivered.push(record); entered.release(); await accepted.promise; },
  });
  const port = createRouterModelInvokerPort(router, { consumeAccounting: createAuxiliaryAccountingConsumer(() => observation) });
  const adapter = createCompactionModelInvokerAdapter(() => port, port.consumeAccounting!);
  let completed = false;
  const running = drain(adapter.stream(request, undefined, context)).then(() => { completed = true; });
  try {
    await Promise.race([entered.promise, running]);
    assert.equal(completed, false);
    assert.equal(sends, 1);
    assert.equal(stats.length, 1);
    assert.equal(delivered.length, 1);
    const record = delivered[0]!;
    assert.equal(record.name, "model.auxiliary.completed");
    assert.equal(record.correlation.operationId, context.operationId);
    assert.notEqual(record.correlation.modelInvocationId, context.invocationId);
    const accounting = record.data.accounting as ReturnType<typeof invocationAccounting>;
    assert.equal(accounting.invocationId, record.correlation.modelInvocationId);
    assert.equal(accounting.attempts.length, 1);
    assert.equal(accounting.knownCostUsd, 0.04);
  } finally { accepted.release(); await running; await router.shutdown(); }
  assert.equal(stats.length, 1);
  assert.equal(completed, true);
});
