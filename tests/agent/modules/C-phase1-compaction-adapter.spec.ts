import assert from "node:assert/strict";
import test from "node:test";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../../src/model/index.js";
import { invocationAccounting } from "../../../src/model/protocol/accounting.js";
import { createCompactionModelInvokerAdapter } from "../../../src/agent/modules/llm/compactionModelInvokerAdapter.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../../src/agent/modules/protocol.js";

const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [] };
const context: ModelExecutionContext = {
  sessionId: "s", turnId: "t", runId: "r", operationId: "parent-compaction", invocationId: "parent-call",
  idempotencyKey: "parent-key", workspaceId: "w", operationDeadline: new Date(Date.now() + 60_000).toISOString(),
};
const bill = (execution: ModelExecutionContext) => invocationAccounting(execution.invocationId!, [{
  attemptId: `${execution.invocationId}:attempt`, provider: "p", model: "m", status: "completed",
  usage: { inputTokens: 3, outputTokens: 1, nativeCost: 0.2 }, usageSource: "provider", costUsd: 0.2, costSource: "provider_reported",
}]);
async function drain(stream: AsyncIterable<CanonicalModelEvent>) {
  const events: CanonicalModelEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}
function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

test("compaction resolves one selected port per call and preserves parent scope with independent children", async () => {
  const executions: ModelExecutionContext[] = [];
  const consumed: string[] = [];
  let resolves = 0;
  function port(label: string): ModelInvokerPort {
    return {
      async prepare({ request, context: execution }) {
        executions.push(execution);
        assert.equal(execution.sessionId, context.sessionId);
        assert.equal(execution.turnId, context.turnId);
        assert.equal(execution.runId, context.runId);
        assert.equal(execution.operationId, context.operationId);
        assert.equal(execution.workspaceId, context.workspaceId);
        assert.equal(execution.operationDeadline, context.operationDeadline);
        return { request, provider: "p", model: "m" };
      },
      async *stream() { yield { type: "text_delta", text: label }; },
      async settleInvocation({ context: execution }) { return bill(execution); },
    };
  }
  let selected = port("full");
  const adapter = createCompactionModelInvokerAdapter(() => { resolves++; return selected; }, (accounting, execution) => {
    assert.equal(accounting.invocationId, execution.invocationId);
    assert.equal(accounting.knownCostUsd, 0.2);
    consumed.push(accounting.invocationId);
  });
  const before = { ...context };
  assert.deepEqual(await drain(adapter.stream(request, undefined, context)), [{ type: "text_delta", text: "full" }]);
  selected = port("emergency");
  assert.deepEqual(await drain(adapter.stream(request, undefined, context)), [{ type: "text_delta", text: "emergency" }]);
  assert.equal(resolves, 2);
  assert.equal(new Set(consumed).size, 2);
  assert.notEqual(executions[0]?.invocationId, context.invocationId);
  assert.notEqual(executions[0]?.idempotencyKey, executions[1]?.idempotencyKey);
  assert.deepEqual(context, before);
});

test("compaction rejects missing scope and missing settlement before preparing or sending", async () => {
  let resolves = 0;
  const adapter = createCompactionModelInvokerAdapter(() => {
    resolves++;
    return { async prepare() { assert.fail("must not prepare"); }, async *stream() { assert.fail("must not send"); } };
  }, () => assert.fail("must not account"));
  for (const missing of [undefined, { ...context, operationId: undefined }, { ...context, runId: "" }]) {
    await assert.rejects(drain(adapter.stream(request, undefined, missing)), { code: "COMPACTION_EXECUTION_CONTEXT_REQUIRED" });
  }
  assert.equal(resolves, 0);
  await assert.rejects(drain(adapter.stream(request, undefined, context)), { code: "COMPACTION_ACCOUNTING_UNAVAILABLE" });
  assert.equal(resolves, 1);
});

test("compaction awaits accounting consumer after normal stream completion", async () => {
  const entered = gate(), consumer = gate();
  let streamClosed = false, completed = false;
  const adapter = createCompactionModelInvokerAdapter(() => ({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    async *stream() { try { yield { type: "message_end", finishReason: "stop" }; } finally { streamClosed = true; } },
    async settleInvocation({ context: execution }) { assert.equal(streamClosed, true); return bill(execution); },
  }), async () => { entered.release(); await consumer.promise; });
  const running = drain(adapter.stream(request, undefined, context)).then(() => { completed = true; });
  try {
    await entered.promise;
    assert.equal(completed, false);
  } finally { consumer.release(); await running; }
  assert.equal(completed, true);
});

test("compaction early return drains yielded cleanup before settlement and consumer", async () => {
  const entered = gate(), cleanup = gate();
  const order: string[] = [];
  const adapter = createCompactionModelInvokerAdapter(() => ({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    stream() {
      let cleanupYielded = false;
      return { [Symbol.asyncIterator]() { return {
        async next() {
          if (cleanupYielded) { order.push("drained"); return { done: true as const, value: undefined }; }
          return { done: false as const, value: { type: "text_delta" as const, text: "partial" } };
        },
        async return() {
          entered.release(); await cleanup.promise; cleanupYielded = true;
          return { done: false as const, value: { type: "usage" as const, usage: { nativeCost: 0.2 } } };
        },
      }; } };
    },
    async settleInvocation({ context: execution }) { order.push("settle"); return bill(execution); },
  }), () => { order.push("consumer"); });
  const iterator = adapter.stream(request, undefined, context)[Symbol.asyncIterator]();
  await iterator.next();
  const returning = iterator.return!();
  try { await entered.promise; assert.deepEqual(order, []); }
  finally { cleanup.release(); await returning; }
  assert.deepEqual(order, ["drained", "settle", "consumer"]);
});

for (const source of ["context", "method"] as const) {
  test(`compaction observes original ${source} cancellation and accounts after drain`, async () => {
    const controller = new AbortController();
    const reason = new Error("cancel summary");
    let closed = false, accounted = false;
    const execution = { ...context, abortSignal: source === "context" ? controller.signal : undefined };
    const adapter = createCompactionModelInvokerAdapter(() => ({
      async prepare({ request }) { return { request, provider: "p", model: "m" }; },
      async *stream() {
        try { yield { type: "text_delta", text: "partial" }; }
        finally { closed = true; }
      },
      async settleInvocation({ context: child }) { assert.equal(closed, true); return bill(child); },
    }), (_accounting, child) => { assert.equal(child.abortSignal?.reason, reason); accounted = true; });
    const iterator = adapter.stream(request, source === "method" ? controller.signal : undefined, execution)[Symbol.asyncIterator]();
    await iterator.next();
    execution.abortSignal = new AbortController().signal;
    controller.abort(reason);
    await assert.rejects(iterator.next(), error => error === reason);
    assert.equal(accounted, true);
  });
}

test("compaction preserves primary, cleanup and consumer failures after delivering accounting", async () => {
  const primary = new Error("pull failed"), cleanup = new Error("close failed"), consumer = new Error("consumer failed");
  let settled = false;
  const adapter = createCompactionModelInvokerAdapter(() => ({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    stream() { return { [Symbol.asyncIterator]() { return {
      async next() { throw primary; }, async return() { throw cleanup; },
    }; } }; },
    async settleInvocation({ context: execution }) { settled = true; return bill(execution); },
  }), () => { assert.equal(settled, true); throw consumer; });
  await assert.rejects(drain(adapter.stream(request, undefined, context)), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, primary);
    assert.deepEqual(error.errors, [primary, cleanup, consumer]);
    return true;
  });
});

test("compaction rejects missing or mismatched settlement without fabricating accounting", async () => {
  for (const mismatch of [false, true]) {
    const adapter = createCompactionModelInvokerAdapter(() => ({
      async prepare({ request }) { return { request, provider: "p", model: "m" }; },
      async *stream() { yield { type: "error", error: {
        provider: "p", protocol: "openai", code: "provider_error", message: "unknown", retryable: false,
      } }; },
      async settleInvocation({ context: execution }) { return mismatch ? bill({ ...execution, invocationId: "other" }) : undefined; },
    }), () => assert.fail("must not fabricate accounting"));
    await assert.rejects(drain(adapter.stream(request, undefined, context)), { code: "COMPACTION_ACCOUNTING_UNAVAILABLE" });
  }
});

test("compaction pre-cancellation and expired deadlines resolve no port", async () => {
  const adapter = createCompactionModelInvokerAdapter(() => assert.fail("must not resolve"), () => assert.fail("must not account"));
  const controller = new AbortController();
  const reason = new Error("already cancelled");
  controller.abort(reason);
  await assert.rejects(drain(adapter.stream(request, controller.signal, context)), error => error === reason);
  await assert.rejects(drain(adapter.stream(request, undefined, { ...context, operationDeadline: "2000-01-01T00:00:00Z" })), {
    code: "DEADLINE_EXCEEDED",
  });
});

test("compaction uses the existing accounting wrapper and preserves unknown amounts", async () => {
  const primary = new Error("unknown provider result");
  const port = withInvocationAccounting({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    async *stream() { throw primary; },
  });
  let accounted = false;
  const adapter = createCompactionModelInvokerAdapter(() => port, (accounting, child) => {
    accounted = true;
    assert.equal(accounting.invocationId, child.invocationId);
    assert.equal(accounting.coverage, "single_attempt_estimate");
    assert.equal(accounting.attempts[0]?.usageSource, "unknown");
    assert.equal(accounting.attempts[0]?.costSource, "unknown");
    assert.equal(accounting.attempts[0]?.usage, undefined);
    assert.equal(accounting.attempts[0]?.costUsd, undefined);
  });
  await assert.rejects(drain(adapter.stream(request, undefined, context)), error => error === primary);
  assert.equal(accounted, true);
});

test("compaction keeps stream and settlement errors when settlement rejects", async () => {
  const primary = new Error("pull failure"), settlement = new Error("settlement failure");
  const adapter = createCompactionModelInvokerAdapter(() => ({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    async *stream() { throw primary; },
    async settleInvocation() { throw settlement; },
  }), () => assert.fail("no settlement to consume"));
  await assert.rejects(drain(adapter.stream(request, undefined, context)), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, primary);
    assert.deepEqual(error.errors, [primary, settlement]);
    return true;
  });
});

test("compaction deadline waits for pending stream and cleanup before accounting", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });
  const entered = gate(), cleanup = gate();
  let closed = false, accounted = false;
  const adapter = createCompactionModelInvokerAdapter(() => ({
    async prepare({ request }) { return { request, provider: "p", model: "m" }; },
    async *stream({ context: child }) {
      try {
        await new Promise<void>((_resolve, reject) => {
          child.abortSignal!.addEventListener("abort", () => reject(child.abortSignal!.reason), { once: true });
          entered.release();
        });
      } finally { await cleanup.promise; closed = true; }
    },
    async settleInvocation({ context: child }) { assert.equal(closed, true); return bill(child); },
  }), () => { accounted = true; });
  const running = drain(adapter.stream(request, undefined, {
    ...context, operationDeadline: new Date(Date.now() + 10).toISOString(),
  }));
  const rejected = assert.rejects(running, { code: "DEADLINE_EXCEEDED" });
  try {
    await entered.promise;
    t.mock.timers.tick(10);
    assert.equal(accounted, false);
    assert.equal(closed, false);
  } finally { cleanup.release(); await rejected; }
  assert.equal(accounted, true);
});
