import assert from "node:assert/strict";
import test from "node:test";
import { createModelRuntime, type CanonicalModelEvent, type CanonicalModelRequest } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import type { AgentRouterRuntime } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { ModelRuntimeOptions } from "../../src/model/streaming/streamModel.js";
import type { InvocationLogRecord } from "../../src/storage/invocationStorage.js";
import type { ModelInvocationAccounting } from "../../src/model/protocol/accounting.js";

const request: CanonicalModelRequest = { provider: "primary", model: "model",
  messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
function fixture(fetch: NonNullable<ModelRuntimeOptions["fetch"]>, enabled = true, baseDelayMs = 0) {
  const raw: InvocationLogRecord[] = [];
  const model = createModelRuntime(parseModelConfig({ providers: Object.fromEntries(["primary", "backup"].map(id => [id, {
    protocol: "openai", url: `https://${id}.test/v1`, apiKey: "test-key", models: { model: {} },
    retry: { streamMaxRetries: 2, baseDelayMs, jitter: 0 },
  }])) }), { fetch });
  const router = createRouterRuntime({ enabled, scenarios: { default: { id: "primary/model", provider: "primary", model: "model" } },
    fallback: { default: [{ id: "backup/model", provider: "backup", model: "model" }], maxFallbacks: 1 },
    transientRetry: { enabled: true, maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: true, maxAttempts: 5 }, stats: { enabled: false },
  }, { modelRuntime: model });
  const port = createRouterModelInvokerPort(router as unknown as AgentRouterRuntime, {
    invocationLogSink: { stage() {}, async append(record) { raw.push(record); } }, workspaceId: "w",
  });
  return { router, port, raw };
}
async function consume(f: ReturnType<typeof fixture>, abortSignal?: AbortSignal, operationDeadline?: string) {
  const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "logical", abortSignal, operationDeadline };
  const prepared = await f.port.prepare({ request, context });
  const events: CanonicalModelEvent[] = [];
  for await (const event of f.port.stream({ prepared, context })) events.push(event);
  const accounting = await f.port.settleInvocation!({ prepared, context });
  return { events, accounting };
}

for (const enabled of [false, true]) {
  test(`Router enabled=${enabled} cannot multiply the exhausted M12 connection budget`, async () => {
    let sends = 0;
    const f = fixture(async () => { sends++; throw Object.assign(new Error("not connected"), { code: "ECONNREFUSED" }); }, enabled);
    try {
      const result = await consume(f);
      assert.equal(sends, 3);
      assert.equal(f.raw.length, 3);
      assert.deepEqual(f.raw.map(r => r.attempt), [1, 2, 3]);
      assert.ok(f.raw.every(r => r.logicalCallId === "logical" && r.provider === "primary"));
      assert.equal(result.events.find(e => e.type === "error")?.error.retryable, false);
    } finally { await f.router.shutdown(); }
  });
}

for (const kind of ["reset", "partial", "empty", "server"] as const) {
  test(`Router ${kind} response does not fall back or resend`, async () => {
    let sends = 0;
    const f = fixture(async () => {
      sends++;
      if (kind === "reset") throw Object.assign(new Error("connection reset"), { code: "ECONNRESET" });
      if (kind === "server") return new Response('{"error":{"message":"server failed"}}', { status: 503 });
      const body = kind === "empty" ? "data: [DONE]\n\n"
        : 'data: {"choices":[{"delta":{"content":"partial"}}],"usage":{"prompt_tokens":5,"completion_tokens":2,"cost":0.03}}\n\n';
      return new Response(body, { headers: { "content-type": "text/event-stream" } });
    });
    try {
      const { events, accounting } = await consume(f);
      assert.equal(sends, 1);
      assert.equal(f.raw.length, 1);
      if (kind !== "empty") assert.equal(events.find(e => e.type === "error")?.error.code, "RESULT_UNKNOWN");
      if (kind === "partial") {
        assert.equal(accounting?.attempts[0]?.usage?.inputTokens, 5);
        assert.equal(accounting?.knownCostUsd, 0.03);
      }
    } finally { await f.router.shutdown(); }
  });
}

test("actual M12 unknown reaches B M06 and prevents a new step", async () => {
  let sends = 0;
  const f = fixture(async () => { sends++; return new Response('data: {"choices":[{"delta":{"content":"partial"}}],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\n',
    { headers: { "content-type": "text/event-stream" } }); });
  const config: AgentRuntimeConfig = { provider: "primary", model: "model", cwd: "/tmp",
    agentLoop: { preset: "legacy" }, permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: f.port, toolExecution: { list: () => [], executeAll: async () => [] },
  } }));
  try {
    const events: string[] = [];
    await assert.rejects(async () => {
      for await (const event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: request.messages }, policy: { maxTurns: 3 } })) events.push(event.type);
    }, error => (error as { code?: string }).code === "AGENT_LOOP_RESULT_UNKNOWN");
    assert.equal(sends, 1);
    assert.equal(f.raw.length, 1);
    assert.equal(events.includes("turn_continued"), false);
    assert.equal(events.includes("turn_completed"), false);
  } finally { await f.router.shutdown(); }
});

test("original absolute deadline stops M12 backoff without a new send", async t => {
  const now = Date.parse("2026-10-19T08:00:00.000Z");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now });
  let sends = 0;
  let entered!: () => void;
  const sent = new Promise<void>(resolve => { entered = resolve; });
  const f = fixture(async () => { sends++; entered(); throw Object.assign(new Error("not connected"), { code: "ECONNREFUSED" }); }, true, 1000);
  // Use the existing provider retry config with a nonzero backoff.
  const pending = consume(f, undefined, new Date(now + 10).toISOString());
  const rejected = assert.rejects(pending, /deadline|DEADLINE/i);
  await sent;
  await new Promise<void>(resolve => setImmediate(resolve));
  t.mock.timers.tick(10);
  try { await rejected; assert.equal(sends, 1); } finally { await f.router.shutdown(); }
});

for (const maxTurns of [2, 3]) {
  test(`actual M12 safe retries and M06 new steps keep separate bounds (maxTurns=${maxTurns})`, async () => {
    let sends = 0;
    const settled: ModelInvocationAccounting[] = [];
    const f = fixture(async () => {
      sends++;
      if (sends % 2 === 1) throw Object.assign(new Error("not connected"), { code: "ECONNREFUSED" });
      return new Response('data: {"choices":[{"delta":{"content":"known"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } });
    });
    const plugin = { id: "known-step-retry", apiVersion: 2 as const, create: () => ({ hooks: {
      afterInvocation: () => ({ decision: { type: "retry" as const, reason: "known completed step" } }),
    } }) };
    const config: AgentRuntimeConfig = { provider: "primary", model: "model", cwd: "/tmp",
      agentLoop: { preset: "legacy", plugins: [{ id: plugin.id }] }, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
    const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
      model: f.port, toolExecution: { list: () => [], executeAll: async () => [] },
    }, lifecycle: { async dispatch(input) {
      if (input.event === "PostModelInvocation" && input.payload?.accounting) {
        settled.push(structuredClone(input.payload.accounting) as ModelInvocationAccounting);
      }
      return { messages: [], effects: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
    } } }), [plugin]);
    try {
      for await (const _event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: request.messages }, policy: { maxTurns } })) {}
      assert.equal(sends, maxTurns * 2);
      assert.equal(f.raw.length, sends);
      const logicalCalls = new Set(f.raw.map(r => r.logicalCallId));
      assert.equal(logicalCalls.size, maxTurns);
      assert.equal(settled.length, maxTurns);
      for (const call of logicalCalls) {
        const attempts = f.raw.filter(r => r.logicalCallId === call);
        assert.deepEqual(attempts.map(r => r.attempt), [1, 2]);
        assert.deepEqual(attempts.map(r => r.outcome), ["transport_error", "success"]);
        const accounting = settled.find(fact => fact.invocationId === call)!;
        assert.equal(accounting.coverage, "attempts");
        assert.deepEqual(accounting.attempts.map(fact => fact.attemptId), attempts.map(fact => fact.requestId));
        assert.deepEqual(accounting.attempts.map(fact => fact.usageSource), ["unknown", "provider"]);
      }
    } finally { await f.router.shutdown(); }
  });
}
