import assert from "node:assert/strict";
import test from "node:test";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import type { ModelRuntime } from "../../src/model/index.js";

test("Router cleanup attempts every owner, preserves multiple failures and shares concurrent disposal", async () => {
  const errors = [new Error("usage"), new Error("token")];
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const model: ModelRuntime = { async *stream() {}, async complete() { throw new Error("unused"); }, getCapabilities() { return {} as never; }, getMultimodal() { return { input: ["text"] }; }, getProviderProtocol() { return "openai"; }, getProviderBaseUrl() { return "https://fixture.invalid"; } };
  const router = createRouterRuntime({ enabled: false }, { modelRuntime: model,
    usageObserver: { stats: {} as never, getSessionUsage() { return undefined; }, observeSessionUsage() {}, observeRequest() {}, async dispose() { calls.push("usage"); await gate; throw errors[0]; } },
    tokenMeter: { estimateInput() { return 0; }, estimateOutput() { return 0; }, dispose() { calls.push("token"); throw errors[1]; } },
    fallbackPolicy: { plan() { return { attempts: [] }; }, candidates() { return []; }, isEligible() { return false; }, dispose() { calls.push("fallback"); } },
    requestMaterializer: { materialize(_decision, request) { return request; }, dispose() { calls.push("materializer"); } },
    cachePolicy: { apply() {}, dispose() { calls.push("cache"); } } as never,
    orchestrationPolicy: { apply() {}, dispose() { calls.push("orchestration"); } } as never,
    providerHealth: { shouldSkip() { return false; }, recordFailure() {}, recordSuccess() {}, dispose() { calls.push("health"); } },
  });
  const first = router.shutdown();
  const second = router.shutdown();
  assert.equal(first, second);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ["usage"]);
  release();
  await assert.rejects(first, error => error instanceof AggregateError && assert.deepEqual(error.errors, errors) === undefined);
  assert.deepEqual(calls, ["usage", "token", "fallback", "materializer", "cache", "orchestration", "health"]);
  assert.equal(router.shutdown(), first);
});

test("Router stops admission then waits for the accepted stream finally before owned cleanup", async () => {
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const model: ModelRuntime = { async *stream() { try { yield { type: "message_start", role: "assistant" }; } finally { calls.push("drain-start"); await gate; calls.push("drained"); } }, async complete() { throw new Error("unused"); }, getCapabilities() { return {} as never; }, getMultimodal() { return { input: ["text"] }; }, getProviderProtocol() { return "openai"; }, getProviderBaseUrl() { return "https://fixture.invalid"; } };
  const router = createRouterRuntime({ enabled: false }, { modelRuntime: model, usageObserver: { stats: {} as never, getSessionUsage() { return undefined; }, observeSessionUsage() {}, observeRequest() {}, async dispose() { calls.push("disposed"); } } });
  const decision = { provider: "p", model: "m", scenarioType: "default" as const, isSubagent: false, orchestrating: false, resolvedFrom: "scenario" as const, mutations: {} };
  const request = { provider: "p", model: "m", messages: [] };
  const iterator = router.execute(decision, request, { sessionId: "s", turnId: "t" })[Symbol.asyncIterator]();
  await iterator.next();
  const shutdown = router.shutdown();
  await assert.rejects(router.decide({ request, sessionId: "s", isMainAgent: true }), /stopping/);
  assert.throws(() => router.execute(decision, request, { sessionId: "s", turnId: "next" }), /stopping/);
  const closing = iterator.return!();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ["drain-start"]);
  release();
  await closing; await shutdown;
  assert.deepEqual(calls, ["drain-start", "drained", "disposed"]);
});
