import assert from "node:assert/strict";
import test from "node:test";
import { complete, streamModel } from "../../src/model/streaming/streamModel.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { withInvocationAccounting } from "../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { isModelCleanupFailure } from "../../src/model/streaming/cleanupErrorSource.js";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../src/model/protocol/canonical.js";

const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
const config = parseModelConfig({ providers: { p: { protocol: "openai", url: "https://example.test/v1", apiKey: "local",
  models: { m: {} }, retry: { requestMaxRetries: 0, streamMaxRetries: 0 } } } });
async function drain(stream: AsyncIterable<unknown>) { for await (const _event of stream) {} }
async function failure(call: Promise<unknown>): Promise<unknown> {
  return call.then(() => assert.fail("expected original cancellation"), error => error);
}

for (const method of ["complete", "stream"] as const) {
  test(`native ${method} preserves original first string reason after admitted fetch`, async () => {
    const controller = new AbortController();
    const foreign = new DOMException("session_closed", "AbortError");
    let sends = 0, accounting = 0;
    const options = { signal: controller.signal, onTransportAccounting() { accounting++; }, fetch: async () => {
      sends++;
      controller.abort("session_closed");
      controller.abort("later_reason");
      throw foreign;
    } };
    const error = await failure(method === "complete" ? complete(request, config, options) : drain(streamModel(request, config, options)));
    assert.equal(Object.is(error, controller.signal.reason), true);
    assert.equal(error, "session_closed");
    assert.notEqual(error, foreign);
    assert.equal(sends, 1);
    assert.equal(accounting, 1);
  });
}

test("native pre-aborted non-Error reasons retain exact values without sending", async () => {
  for (const reason of ["", false, 0, null, NaN, { source: "original" }, Symbol("original")]) {
    const controller = new AbortController(); controller.abort(reason);
    let sends = 0;
    const error = await failure(complete(request, config, { signal: controller.signal, fetch: async () => { sends++; assert.fail("pre-aborted send"); } }));
    assert.equal(Object.is(error, reason), true);
    assert.equal(sends, 0);
  }
});

test("foreign same-shape provider DOMException is not replaced without original cancellation", async () => {
  const controller = new AbortController();
  const foreign = new DOMException("session_closed", "AbortError");
  const reader = { async read() { throw foreign; }, async cancel() {}, releaseLock() {} };
  const response = { ok: true, status: 200, body: { getReader() { return reader; } } } as unknown as Response;
  assert.equal(await failure(complete(request, config, { signal: controller.signal, fetch: async () => response })), foreign);
  assert.equal(controller.signal.aborted, false);
  assert.equal(Object.is(foreign, controller.signal.reason), false);
});

for (const cleanupFails of [false, true]) {
  test(`native body cancellation preserves reason and cleanup error=${cleanupFails}`, async () => {
    const controller = new AbortController(), cleanup = new Error("original cleanup");
    let cancel = 0, release = 0;
    const reader = {
      read() { controller.abort("session_closed"); return Promise.resolve({ done: false, value: new Uint8Array() }); },
      async cancel() { cancel++; if (cleanupFails) throw cleanup; },
      releaseLock() { release++; },
    };
    const response = { ok: true, status: 200, body: { getReader() { return reader; } } } as unknown as Response;
    const error = await failure(complete(request, config, { signal: controller.signal, fetch: async () => response }));
    if (cleanupFails) {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.errors[0], controller.signal.reason);
      assert.equal(error.errors[1], cleanup);
      assert.equal(error.cause, controller.signal.reason);
      assert.equal(isModelCleanupFailure(error), true);
      assert.equal(isModelCleanupFailure(cleanup), true);
    } else assert.equal(error, controller.signal.reason);
    assert.equal(cancel, 1); assert.equal(release, 1);
  });
}

test("cancellation and transport accounting rejection preserve both original reasons", async () => {
  const controller = new AbortController(), accountingError = new Error("original accounting delivery");
  const error = await failure(complete(request, config, { signal: controller.signal,
    fetch: async () => { controller.abort("session_closed"); throw new DOMException("session_closed", "AbortError"); },
    onTransportAccounting() { throw accountingError; } }));
  assert.ok(error instanceof AggregateError);
  assert.deepEqual(error.errors, [controller.signal.reason, accountingError]);
  assert.equal(error.cause, controller.signal.reason);
});

for (const enabled of [false, true]) {
  test(`Router original event boundary preserves first reason enabled=${enabled}`, async () => {
    const controller = new AbortController(); let calls = 0, closes = 0;
    const model = createModelRuntime(config);
    model.stream = async function* (): AsyncIterable<CanonicalModelEvent> {
      calls++;
      try { controller.abort("session_closed"); controller.abort("later_reason"); yield { type: "message_start", role: "assistant" }; }
      finally { closes++; }
    };
    const router = createRouterRuntime({ enabled, stats: { enabled: false } }, { modelRuntime: model });
    try {
      const error = await failure(drain(router.execute({ provider: "p", model: "m", scenarioType: "explicit", isSubagent: false,
        orchestrating: false, resolvedFrom: "explicit", mutations: {} }, request, { sessionId: "s", turnId: "t", abortSignal: controller.signal })));
      assert.equal(Object.is(error, controller.signal.reason), true);
      assert.equal(calls, 1); assert.equal(closes, 1);
    } finally { await router.shutdown(); }
  });
}

test("Port settlement rejection cannot replace or hide original primitive cancellation", async () => {
  const settlement = new Error("original settlement"); let settlements = 0;
  const port = withInvocationAccounting({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    async *stream() { throw "session_closed"; },
    async settleInvocation() { settlements++; throw settlement; },
  });
  const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "i" };
  const prepared = await port.prepare({ request, context });
  const error = await failure(drain(port.stream({ prepared, context })));
  assert.ok(error instanceof AggregateError);
  assert.deepEqual(error.errors, ["session_closed", settlement]);
  assert.equal(error.cause, "session_closed"); assert.equal(settlements, 1);
});
