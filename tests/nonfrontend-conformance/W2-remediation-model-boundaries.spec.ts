import assert from "node:assert/strict";
import test from "node:test";
import { withInvocationAccounting } from "../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelInvokerPort } from "../../src/agent/modules/llm/hostModelInvokerPort.js";
import { TelemetryObserverRegistry } from "../../src/telemetry/TelemetryObserverRegistry.js";

for (const primary of [false, true]) {
  test(`accounting preserves all original failures and settles once (primary=${primary})`, async () => {
    const main = new Error("main"), cleanup = new Error("cleanup"), settlement = new Error("settlement");
    let settlements = 0;
    const port = withInvocationAccounting({
      prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      stream: () => ({ [Symbol.asyncIterator]: () => ({
        async next() { if (primary) throw main; return { done: false, value: { type: "text_delta" as const, text: "partial" } }; },
        async return() { throw cleanup; },
      }) }),
      async settleInvocation() { settlements++; throw settlement; },
    });
    const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "i" };
    const prepared = await port.prepare({ request: { provider: "p", model: "m", messages: [] }, context });
    await assert.rejects(async () => { for await (const _event of port.stream({ prepared, context })) break; }, error => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(error.errors, primary ? [main, cleanup, settlement] : [cleanup, settlement]);
      assert.equal(error.cause, primary ? main : cleanup);
      return true;
    });
    assert.equal(settlements, 1);
  });
}

test("host prepared copies keep their original port capability and reject serialization without dispatch", async () => {
  let calls = 0;
  const request = { provider: "p", model: "m", messages: [] };
  const client: Parameters<typeof createHostModelInvokerPort>[0] = async call => {
    calls++;
    return { kind: "response", messageId: "response", inReplyTo: call.requestId, ok: true, payload: { request } };
  };
  const port = createHostModelInvokerPort(client, { methods: ["materialize_prepared_request"] });
  const other = createHostModelInvokerPort(client, { methods: ["materialize_prepared_request"] });
  const prepared = await port.prepare({ request, context: { sessionId: "s", turnId: "t", runId: "r" } });
  await port.materializePreparedRequest!({ ...prepared }, request);
  for (const attempt of [() => other.materializePreparedRequest!({ ...prepared }, request),
    () => port.materializePreparedRequest!(structuredClone(prepared), request)]) {
    await assert.rejects(attempt, error => (error as { code?: string }).code === "INVALID_MODEL_RESPONSE");
  }
  assert.equal(calls, 1);
});

test("failed telemetry disposal retains draining ownership and the original rejection", async () => {
  const registry = new TelemetryObserverRegistry();
  const failure = new Error("dispose failed");
  let calls = 0;
  registry.register("fixture", { observe() {}, dispose() { calls++; throw failure; } });
  const first = registry.dispose();
  assert.equal(registry.dispose(), first);
  await assert.rejects(first, error => error === failure);
  assert.equal(registry.state, "draining");
  assert.equal(calls, 1);
});
