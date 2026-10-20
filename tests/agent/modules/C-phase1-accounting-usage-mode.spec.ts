import assert from "node:assert/strict";
import test from "node:test";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import type { ModelInvokerPort } from "../../../src/agent/modules/protocol.js";

const request = { provider: "fallback", model: "model", messages: [] };
const context = (signal?: AbortSignal) => ({
  sessionId: "session",
  turnId: "turn",
  runId: "run",
  operationId: "operation",
  invocationId: "invocation",
  ...(signal ? { abortSignal: signal } : {}),
});

function prepare(): ModelInvokerPort["prepare"] {
  return async ({ request: next }) => ({ request: next, provider: next.provider, model: next.model });
}

function definedUsage(usage: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  return usage && Object.fromEntries(Object.entries(usage).filter(([, value]) => value !== undefined));
}

async function settle(
  port: ModelInvokerPort,
  prepared: Awaited<ReturnType<ModelInvokerPort["prepare"]>>,
  execution: ReturnType<typeof context>,
) {
  for await (const _event of port.stream({ prepared, context: execution })) { /* drain */ }
  return port.settleInvocation!({ prepared, context: execution });
}

test("negotiated snapshots stay keyed to original attempts and omitted fields inherit locally", async () => {
  const port = withInvocationAccounting({
    usageMode: "snapshot" as const,
    prepare: prepare(),
    async *stream() {
      yield { type: "request_started" as const, attemptId: "attempt-a", provider: "provider-a", model: "model-a" };
      yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-a", usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12, nativeCost: 0.1 } };
      yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-a", usage: { outputTokens: 3 } };
      yield { type: "message_end" as const, finishReason: "stop" as const };
      yield { type: "request_started" as const, attemptId: "attempt-b", provider: "provider-b", model: "model-b" };
      yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-b", usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5, nativeCost: 0.2 } };
      yield { type: "message_end" as const, finishReason: "stop" as const };
    },
  });
  const execution = context();
  const prepared = await port.prepare({ request, context: execution });
  const accounting = await settle(port, prepared, execution);
  assert.equal(accounting?.coverage, "attempts");
  assert.deepEqual(accounting?.attempts.map(attempt => ({ ...attempt, usage: definedUsage(attempt.usage) })), [
    { attemptId: "attempt-a", provider: "provider-a", model: "model-a", status: "completed",
      usage: { inputTokens: 10, outputTokens: 3, totalTokens: 12, nativeCost: 0.1 },
      usageSource: "provider", costUsd: 0.1, costSource: "provider_reported" },
    { attemptId: "attempt-b", provider: "provider-b", model: "model-b", status: "completed",
      usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5, nativeCost: 0.2 },
      usageSource: "provider", costUsd: 0.2, costSource: "provider_reported" },
  ].map(attempt => ({ ...attempt, usage: definedUsage(attempt.usage) })));
  assert.ok(Math.abs((accounting?.knownCostUsd ?? 0) - 0.3) < Number.EPSILON);
});

test("negotiated cancellation drains cleanup usage for every attempt", async () => {
  const controller = new AbortController();
  const port = withInvocationAccounting({
    usageMode: "snapshot" as const,
    prepare: prepare(),
    async *stream({ context: execution }) {
      try {
        yield { type: "request_started" as const, attemptId: "attempt-a", provider: "p", model: "a" };
        yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-a", usage: { inputTokens: 2, outputTokens: 1, totalTokens: 3 } };
        yield { type: "request_started" as const, attemptId: "attempt-b", provider: "p", model: "b" };
        yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-b", usage: { inputTokens: 5, outputTokens: 1, totalTokens: 6 } };
        await new Promise<void>(resolve => execution.abortSignal!.addEventListener("abort", () => resolve(), { once: true }));
      } finally {
        yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-b", usage: { outputTokens: 2, totalTokens: 7 } };
      }
    },
  });
  const execution = context(controller.signal);
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  for (let index = 0; index < 4; index++) await iterator.next();
  controller.abort(new Error("cancelled"));
  await assert.rejects(iterator.next(), /cancelled/);
  const accounting = await port.settleInvocation!({ prepared, context: execution });
  assert.deepEqual(accounting?.attempts.map(attempt => ({ id: attempt.attemptId, status: attempt.status, usage: definedUsage(attempt.usage) })), [
    { id: "attempt-a", status: "cancelled", usage: { inputTokens: 2, outputTokens: 1, totalTokens: 3 } },
    { id: "attempt-b", status: "cancelled", usage: { inputTokens: 5, outputTokens: 2, totalTokens: 7 } },
  ]);
});

test("explicit mode rejects an unnegotiated producer event", async () => {
  const port = withInvocationAccounting({
    usageMode: "snapshot" as const,
    prepare: prepare(),
    async *stream() {
      yield { type: "usage" as const, usageMode: "delta" as const, attemptId: "attempt", usage: { outputTokens: 1 } };
    },
  });
  const execution = context();
  const prepared = await port.prepare({ request, context: execution });
  await assert.rejects(async () => {
    for await (const _event of port.stream({ prepared, context: execution })) { /* drain */ }
  }, { code: "MODEL_USAGE_MODE_MISMATCH" });
});

test("accounting wrapper preserves the negotiated usage capability", () => {
  const delegate: ModelInvokerPort = {
    usageMode: "delta",
    prepare: prepare(),
    async *stream() { /* capability-only fixture */ },
  };
  assert.equal(withInvocationAccounting(delegate).usageMode, "delta");
});

test("legacy consumers do not authenticate mode fields from an event", async () => {
  const port = withInvocationAccounting({
    prepare: prepare(),
    async *stream() {
      yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-a", usage: { inputTokens: 3 } };
      yield { type: "usage" as const, usageMode: "snapshot" as const, attemptId: "attempt-b", usage: { outputTokens: 2 } };
    },
  });
  const execution = context();
  const prepared = await port.prepare({ request, context: execution });
  const accounting = await settle(port, prepared, execution);
  assert.equal(accounting?.coverage, "single_attempt_estimate");
  assert.equal(accounting?.attempts.length, 1);
  assert.deepEqual(accounting?.attempts[0]?.usage, { outputTokens: 2 });
});

test("host producer and consumer must both select the same usage mode", async () => {
  const port = createHostModelInvokerPort(async call => ({
    kind: "response" as const,
    messageId: "response",
    inReplyTo: call.requestId,
    ok: true,
    payload: { events: [{ type: "usage", usageMode: "delta", attemptId: "attempt", usage: { outputTokens: 1 } }], done: true },
  }), { methods: ["stream"], usageMode: "snapshot" });
  const execution = context();
  const prepared = await port.prepare({ request, context: execution });
  await assert.rejects(async () => {
    for await (const _event of port.stream({ prepared, context: execution })) { /* drain */ }
  }, { code: "MODEL_USAGE_MODE_MISMATCH" });
});
