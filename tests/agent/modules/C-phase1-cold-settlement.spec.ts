import assert from "node:assert/strict";
import test from "node:test";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../../src/model/index.js";
import { invocationAccounting, type ModelInvocationIdentity, type ModelInvocationSettlementPort } from "../../../src/model/protocol/accounting.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { createRouterModelInvokerPort } from "../../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import type { ModelExecutionContext, ModelInvokerPort, ModuleResponse } from "../../../src/agent/modules/protocol.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";

const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [] };
const context: ModelExecutionContext = { sessionId: "s", turnId: "t", runId: "r", operationId: "o", invocationId: "i" };
const accounting = invocationAccounting("i", [{ attemptId: "a", provider: "p", model: "m", status: "completed", usageSource: "unknown", costSource: "unknown" }]);
const identity: ModelInvocationIdentity = { sessionId: "s", turnId: "t", runId: "r", operationId: "o", invocationId: "i" };
async function drain(stream: AsyncIterable<CanonicalModelEvent>) { for await (const _event of stream) {} }
function response(payload: Record<string, unknown>): ModuleResponse {
  return { kind: "response", messageId: "response", inReplyTo: "request", ok: true, payload };
}
function settlementPort(overrides: Partial<ModelInvocationSettlementPort> = {}): ModelInvocationSettlementPort & { records: Array<[ModelInvocationIdentity, typeof accounting]> } {
  const records: Array<[ModelInvocationIdentity, typeof accounting]> = [];
  return {
    records,
    async record(nextIdentity, nextAccounting) { records.push([structuredClone(nextIdentity), structuredClone(nextAccounting)]); },
    async query() { return { state: "unknown" as const }; },
    ...overrides,
  };
}

test("accounting wrapper records only after drain and awaits the owner", async () => {
  let release!: () => void;
  const accepted = new Promise<void>(resolve => { release = resolve; });
  let entered = false;
  const owner = settlementPort({ async record(nextIdentity, nextAccounting) {
    entered = true;
    assert.deepEqual(nextIdentity, identity);
    assert.deepEqual(nextAccounting, accounting);
    await accepted;
  } });
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "p", model: "m" }; },
    async *stream() { yield { type: "message_end", finishReason: "stop" }; },
    async settleInvocation() { return accounting; },
  }, undefined, owner);
  const prepared = await port.prepare({ request, context });
  let completed = false;
  const running = drain(port.stream({ prepared, context })).then(() => { completed = true; });
  for (let n = 0; n < 20 && !entered; n++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(entered, true);
  assert.equal(completed, false);
  release();
  await running;
  assert.equal(completed, true);
});

test("record failure remains the original finalization error and does not replay the model", async () => {
  const failure = new Error("transcript append failed");
  let prepares = 0, streams = 0, records = 0;
  const owner = settlementPort({ async record() { records++; throw failure; } });
  const port = withInvocationAccounting({
    async prepare() { prepares++; return { request, provider: "p", model: "m" }; },
    async *stream() { streams++; yield { type: "message_end", finishReason: "stop" }; },
    async settleInvocation() { return accounting; },
  }, undefined, owner);
  const prepared = await port.prepare({ request, context });
  await assert.rejects(drain(port.stream({ prepared, context })), error => error === failure);
  assert.deepEqual([prepares, streams, records], [1, 1, 1]);
});

test("cold query delegates to the owner and never uses prepared cache or invokes the model", async () => {
  const queried: ModelInvocationIdentity[] = [];
  let prepares = 0, streams = 0;
  const owner = settlementPort({ async query(nextIdentity) {
    queried.push(structuredClone(nextIdentity));
    return { state: "settled" as const, accounting };
  } });
  const port = withInvocationAccounting({
    async prepare() { prepares++; return { request, provider: "p", model: "m" }; },
    async *stream() { streams++; },
  }, undefined, owner);
  assert.deepEqual(await port.queryInvocationAccounting!(identity), { state: "settled", accounting });
  assert.deepEqual(queried, [identity]);
  assert.deepEqual([prepares, streams], [0, 0]);
});

test("missing settlement identity rejects after the original local settlement without fabricating a key", async () => {
  let records = 0;
  const owner = settlementPort({ async record() { records++; } });
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "p", model: "m" }; },
    async *stream() { yield { type: "message_end", finishReason: "stop" }; },
    async settleInvocation() { return accounting; },
  }, undefined, owner);
  const prepared = await port.prepare({ request, context: { ...context, operationId: undefined } });
  await assert.rejects(drain(port.stream({ prepared, context: { ...context, operationId: undefined } })), { code: "MODEL_SETTLEMENT_IDENTITY_REQUIRED" });
  assert.equal(records, 0);
});

test("host query uses the remote query operation and validates unknown without prepare or stream", async () => {
  const calls: string[] = [];
  const port = createHostModelInvokerPort(async call => {
    calls.push(String(call.payload.operation));
    assert.deepEqual(call.payload.identity, identity);
    return response({ state: "unknown" });
  }, { methods: ["query_invocation_accounting"] });
  assert.deepEqual(await port.queryInvocationAccounting!(identity), { state: "unknown" });
  assert.deepEqual(calls, ["query_invocation_accounting"]);
});

test("host remote query preserves settled accounting and rejects malformed results", async () => {
  const good = createHostModelInvokerPort(async () => response({ state: "settled", accounting }), {
    methods: ["query_invocation_accounting"],
  });
  assert.deepEqual(await good.queryInvocationAccounting!(identity), { state: "settled", accounting });
  const bad = createHostModelInvokerPort(async () => response({ state: "settled", accounting: { invocationId: "wrong" } }), {
    methods: ["query_invocation_accounting"],
  });
  await assert.rejects(bad.queryInvocationAccounting!(identity), { code: "INVALID_MODEL_RESPONSE" });
});

test("host settlement records remote accounting only after the remote settle response", async () => {
  const order: string[] = [];
  const owner = settlementPort({ async record(nextIdentity, nextAccounting) {
    order.push("record");
    assert.deepEqual(nextIdentity, identity);
    assert.deepEqual(nextAccounting, accounting);
  } });
  const port = createHostModelInvokerPort(async call => {
    order.push(String(call.payload.operation));
    if (call.payload.operation === "prepare") return response({ prepared: { request, provider: "p", model: "m" } });
    if (call.payload.operation === "stream") return response({ events: [{ type: "message_end", finishReason: "stop" }] });
    if (call.payload.operation === "settle_invocation") return response({ accounting });
    throw new Error("unexpected operation");
  }, { methods: ["prepare", "stream", "settle_invocation"], settlementPort: owner });
  const prepared = await port.prepare({ request, context });
  await drain(port.stream({ prepared, context }));
  assert.deepEqual(await port.settleInvocation!({ prepared, context }), accounting);
  assert.deepEqual(order, ["prepare", "stream", "settle_invocation", "record"]);
});

test("router exposes owner query and records through the same accounting wrapper", async () => {
  const owner = settlementPort({ async query(nextIdentity) {
    assert.deepEqual(nextIdentity, identity);
    return { state: "unknown" as const };
  } });
  const router = createRouterRuntime({ enabled: false, scenarios: { default: { id: "p/m", provider: "p", model: "m" } } }, {
    modelRuntime: { async *stream() {} } as never,
  });
  try {
    const port = createRouterModelInvokerPort(router, { settlementPort: owner });
    assert.deepEqual(await port.queryInvocationAccounting!(identity), { state: "unknown" });
  } finally { await router.shutdown(); }
});

test("delegate query remains available when no replacement settlement owner is supplied", async () => {
  const owner = settlementPort();
  const delegate: ModelInvokerPort = {
    async prepare() { return { request, provider: "p", model: "m" }; },
    async *stream() {},
    async queryInvocationAccounting(nextIdentity) { assert.deepEqual(nextIdentity, identity); return { state: "unknown" }; },
  };
  const wrapped = withInvocationAccounting(delegate);
  assert.deepEqual(await wrapped.queryInvocationAccounting!(identity), { state: "unknown" });
  assert.equal(owner.records.length, 0);
});
