import assert from "node:assert/strict";
import test from "node:test";
import { createRouterModelInvokerPort } from "../../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { ModelInvokerPort, PreparedModelInvocation } from "../../../src/agent/modules/protocol.js";
import type { RouterRuntime } from "../../../src/router/RouterRuntime.js";
import type { CanonicalUsageMode } from "../../../src/model/protocol/canonical.js";

const request = { provider: "requested", model: "model", messages: [] };
const context = { sessionId: "s", turnId: "t", runId: "r", operationId: "op", invocationId: "call" };
async function drain(port: ModelInvokerPort, prepared: PreparedModelInvocation) {
  for await (const _event of port.stream({ prepared, context })) { /* drain */ }
}
function fixture() {
  let generation = 1;
  let supported: readonly CanonicalUsageMode[] | undefined = ["snapshot", "delta"];
  const sent: (CanonicalUsageMode | undefined)[] = [];
  const router = {
    getProviderGeneration: () => generation,
    getSupportedUsageModes(provider: string) { assert.equal(provider, "actual"); return supported; },
    async decide() { return { provider: "actual", model: "model", scenarioType: "default" as const,
      isSubagent: false, orchestrating: false, resolvedFrom: "scenario" as const, mutations: {} }; },
    materializeRequest: (_decision: unknown, value: typeof request) => ({ ...value, provider: "actual" }),
    execute: async function* (_decision: unknown, _request: unknown, ctx: { usageMode?: CanonicalUsageMode }) {
      sent.push(ctx.usageMode);
      yield { type: "request_started" as const, provider: "actual", model: "model", attemptId: "original" };
      yield { type: "usage" as const, usageMode: ctx.usageMode, attemptId: "original", usage: { inputTokens: 7 } };
      yield { type: "usage" as const, usageMode: ctx.usageMode, attemptId: "original", usage: { outputTokens: 2 } };
      yield { type: "message_end" as const, finishReason: "stop" as const };
    },
    stream: async function* () {},
  } satisfies Pick<RouterRuntime, "getProviderGeneration" | "getSupportedUsageModes" | "decide" | "execute" | "stream" | "materializeRequest">;
  return { router, sent, replace: () => { generation++; }, declare: (value: typeof supported) => { supported = value; } };
}
test("actual prepared route selects only the call allowance and keeps original attempt aggregation", async () => {
  const f = fixture();
  const port = createRouterModelInvokerPort(f.router);
  const prepared = await port.prepare({ request, context, usageModes: ["snapshot"] });
  assert.equal(prepared.usageMode, "snapshot");
  assert.equal(port.usageMode, undefined);
  const copy = { ...prepared };
  await drain(port, copy);
  const accounting = await port.settleInvocation!({ prepared: copy, context });
  assert.equal(accounting?.attempts[0]?.attemptId, "original");
  assert.equal(accounting?.attempts[0]?.usage?.inputTokens, 7);
  assert.equal(accounting?.attempts[0]?.usage?.outputTokens, 2);
  assert.deepEqual(f.sent, ["snapshot"]);
});
test("no allowance, empty allowance and unknown producer stay legacy", async () => {
  const f = fixture();
  const port = createRouterModelInvokerPort(f.router);
  for (const usageModes of [undefined, []]) {
    const prepared = await port.prepare({ request, context, usageModes });
    assert.equal(prepared.usageMode, undefined);
    await drain(port, prepared);
  }
  f.declare(undefined);
  assert.equal((await port.prepare({ request, context, usageModes: ["snapshot"] })).usageMode, undefined);
  assert.deepEqual(f.sent, [undefined, undefined]);
});
test("prepared mode mutation, foreign capability and changed generation make zero sends", async () => {
  const f = fixture();
  const port = createRouterModelInvokerPort(f.router);
  const prepared = await port.prepare({ request, context, usageModes: ["snapshot"] });
  await assert.rejects(drain(port, { ...prepared, usageMode: "delta" }), { code: "MODEL_USAGE_MODE_MISMATCH" });
  await assert.rejects(drain(port, { request, provider: "actual", model: "model", usageMode: "snapshot" }), { code: "MODEL_USAGE_MODE_MISMATCH" });
  f.replace();
  await assert.rejects(drain(port, prepared), { code: "prepared_provider_replaced" });
  assert.deepEqual(f.sent, []);
});
test("fixed legacy mode remains explicit and conflicting call allowance rejects", async () => {
  const f = fixture();
  const port = createRouterModelInvokerPort(f.router, { usageMode: "snapshot" });
  assert.equal((await port.prepare({ request, context })).usageMode, "snapshot");
  await assert.rejects(port.prepare({ request, context, usageModes: ["delta"] }), { code: "model_usage_mode_unsupported" });
});
test("accounting uses each prepared mode and rejects conflicts before producer stream", async () => {
  let sends = 0;
  const port = withInvocationAccounting({ async prepare({ request }) {
    return { request, provider: request.provider, model: request.model, usageMode: "snapshot" };
  }, async *stream() {
    sends++;
    yield { type: "request_started", provider: "actual", model: "model", attemptId: "a" };
    yield { type: "usage", usageMode: "snapshot", attemptId: "a", usage: { inputTokens: 7 } };
    yield { type: "usage", usageMode: "snapshot", attemptId: "a", usage: { outputTokens: 2 } };
    yield { type: "message_end", finishReason: "stop" };
  } });
  const prepared = await port.prepare({ request, context, usageModes: ["snapshot"] });
  await drain(port, prepared);
  const result = await port.settleInvocation!({ prepared, context });
  assert.equal(result?.attempts[0]?.usage?.inputTokens, 7);
  assert.equal(result?.attempts[0]?.usage?.outputTokens, 2);
  await assert.rejects(port.prepare({ request, context, usageModes: [] }), { code: "MODEL_USAGE_MODE_MISMATCH" });
  const conflicting = withInvocationAccounting({ ...port, usageMode: "delta" });
  await assert.rejects(conflicting.prepare({ request, context, usageModes: ["snapshot"] }), { code: "MODEL_USAGE_MODE_MISMATCH" });
  assert.equal(sends, 1);
});
