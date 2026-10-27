import assert from "node:assert/strict";
import test from "node:test";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { withInvocationAccounting } from "../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createModelRuntime, parseModelConfig } from "../../src/model/index.js";
import { TelemetryObserverRegistry } from "../../src/telemetry/TelemetryObserverRegistry.js";

for (const cancelled of [false, true]) {
  test(`router preparation logs original failure and scope cleanup cancelled=${cancelled}`, async () => {
    const failure = new Error("original preparation failure");
    const cleanup = new Error("original scope release failure");
    const controller = new AbortController();
    const context = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation",
      invocationId: "invocation", abortSignal: controller.signal };
    const port = createRouterModelInvokerPort({ async decide() {
      if (cancelled) controller.abort(failure);
      throw failure;
    } } as never, { judgeAccountingOwnerFactory() {
      return { resolve() { throw new Error("unused child"); }, dispose() { throw cleanup; } };
    } });
    const writes: string[] = [];
    const originalWrite = process.stderr.write;
    process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
    try {
      await assert.rejects(port.prepare({ request: { provider: "p", model: "m", messages: [] }, context }), error => {
        assert.ok(error instanceof AggregateError);
        assert.deepEqual(error.errors, [failure, cleanup]);
        assert.equal(error.cause, failure);
        return true;
      });
    } finally { process.stderr.write = originalWrite; }
    const rows = writes.map(line => JSON.parse(line));
    assert.deepEqual(rows.map(row => [row.operation, row.level]), [
      ["model:router-prepare", cancelled ? "debug" : "error"],
      ["model:judge-scope-release", "warn"],
    ]);
    for (const row of rows) {
      assert.equal(row.sessionId, context.sessionId);
      assert.equal(row.runId, context.runId);
      assert.equal(row.operationId, context.operationId);
      assert.equal(row.invocationId, context.invocationId);
    }
    assert.equal(writes.join("").includes(failure.message), false);
    assert.equal(writes.join("").includes(cleanup.message), false);
  });
}

test("router preparation preserves a sole original error after logging", async () => {
  const original = new Error("original preparation failure");
  const port = createRouterModelInvokerPort({ async decide() { throw original; } } as never);
  const writes: string[] = [];
  const originalWrite = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try {
    await assert.rejects(port.prepare({ request: { provider: "p", model: "m", messages: [] },
      context: { sessionId: "session", turnId: "turn", runId: "run" } }), error => error === original);
  } finally { process.stderr.write = originalWrite; }
  assert.equal(writes.length, 1);
  assert.equal(JSON.parse(writes[0]!).operation, "model:router-prepare");
});

test("accounting cancellation logs debug with parent fields and preserves original rejection", async () => {
  const failure = new Error("original cancellation");
  const controller = new AbortController();
  const context = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation",
    invocationId: "invocation", abortSignal: controller.signal };
  const port = withInvocationAccounting({
    async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
    async *stream() { controller.abort(failure); throw failure; },
  });
  const prepared = await port.prepare({ request: { provider: "p", model: "m", messages: [] }, context });
  const writes: string[] = [];
  const originalWrite = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try {
    await assert.rejects(async () => {
      for await (const _event of port.stream({ prepared, context })) {}
    }, error => error === failure);
  } finally { process.stderr.write = originalWrite; }
  assert.equal(writes.length, 1);
  const row = JSON.parse(writes[0]!);
  assert.deepEqual({ operation: row.operation, level: row.level, sessionId: row.sessionId, runId: row.runId,
    operationId: row.operationId, invocationId: row.invocationId }, {
    operation: "model:accounting-stream", level: "debug", sessionId: "session", runId: "run",
    operationId: "operation", invocationId: "invocation",
  });
  assert.equal((await port.settleInvocation!({ prepared, context }))?.attempts[0]?.status, "cancelled");
});

test("native request cancellation logs debug and does not mislabel provider as operation", async () => {
  const controller = new AbortController();
  const failure = new Error("cancel native request");
  const model = createModelRuntime(parseModelConfig({ providers: { p: {
    protocol: "openai", url: "https://fixture.test/v1", apiKey: "fixture", models: { m: {} },
  } } }), { fetch: async () => { controller.abort(failure); throw failure; } });
  const writes: string[] = [];
  const originalWrite = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try {
    await assert.rejects(async () => {
      for await (const _event of model.stream({ provider: "p", model: "m", messages: [] }, { signal: controller.signal })) {}
    });
  } finally { process.stderr.write = originalWrite; }
  const rows = writes.map(line => JSON.parse(line));
  assert.ok(rows.length >= 1);
  for (const row of rows) {
    assert.equal(row.level, "debug");
    assert.equal(row.providerId, "p");
    assert.equal(row.operationId, undefined);
  }
});

test("telemetry disposal rejection is logged at its owner and retains the original error", async () => {
  const failure = new Error("original disposal failure");
  const registry = new TelemetryObserverRegistry();
  registry.register("fixture", { observe() {}, dispose() { throw failure; } });
  const writes: string[] = [];
  const originalWrite = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try { await assert.rejects(registry.dispose(), error => error === failure); }
  finally { process.stderr.write = originalWrite; }
  assert.equal(writes.length, 1);
  const row = JSON.parse(writes[0]!);
  assert.equal(row.operation, "telemetry.observer.dispose");
  assert.equal(row.level, "warn");
  assert.equal(registry.state, "draining");
});
