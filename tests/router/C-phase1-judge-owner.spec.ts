import assert from "node:assert/strict";
import test from "node:test";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { withInvocationAccounting } from "../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { JudgeAccountingResolver, JudgeAccountingScope } from "../../src/router/provider/JudgeAccountingScope.js";
import type { ModelExecutionContext } from "../../src/agent/modules/protocol.js";
import type { ModelInvocationAccounting } from "../../src/model/protocol/accounting.js";
import type { RouterUsageObservation } from "../../src/router/usage/RouterUsageObserver.js";
import { createNativeRouterUsageObserver } from "../../src/router/usage/RouterUsageObserver.js";

const request = { provider: "primary", model: "model", messages: [{ role: "user" as const,
  content: [{ type: "text" as const, text: "Please classify this request" }] }] };
const parent: ModelExecutionContext = { sessionId: "s", turnId: "t", runId: "r", operationId: "op", invocationId: "parent" };
function gate() {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  return { wait, release };
}
function fixture(options: { consume?: () => Promise<void>; unknown?: boolean } = {}) {
  const rows: RouterUsageObservation[] = [];
  const observer = createNativeRouterUsageObserver({ statsConfig: { enabled: false } });
  let sends = 0;
  let consumed = 0;
  let disposed = 0;
  let escaped: JudgeAccountingResolver | undefined;
  let child: ModelExecutionContext | undefined;
  const stored = new Map<string, ModelInvocationAccounting>();
  const router = createRouterRuntime({ enabled: true, stats: { enabled: false },
    scenarios: { default: { id: "primary/model", provider: "primary", model: "model" } },
    tokenSaver: { enabled: true, judgeTimeoutMs: 5000, judge: { id: "judge/model", provider: "judge", model: "model" },
      defaultTier: "simple", tiers: { simple: { model: { id: "primary/model", provider: "primary", model: "model" } } } },
  }, { modelInvoker: { getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined, stream: async function* () {} },
    usageObserver: { ...observer, observeRequest(row) { rows.push(row); observer.observeRequest(row); } },
    judgeInvoker: { forExecution(execution, scope: JudgeAccountingScope) {
      child = execution;
      const fact = { attemptId: "original-judge", provider: "judge", model: "model", status: "completed" as const,
        usage: { inputTokens: 7, outputTokens: 2 }, usageSource: "provider" as const, costSource: "unknown" };
      const delegate = withInvocationAccounting({
        async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
        async *stream() {
          sends++;
          scope.observeAttempt(fact, execution);
          scope.observeAttempt(fact, execution);
          yield { type: "text_delta", text: "<tier>simple</tier>" };
          yield { type: "message_end", finishReason: "stop" };
        },
        async settleInvocation() { return { invocationId: execution.invocationId!, coverage: "attempts", attempts: [fact], knownCostUsd: 0 }; },
      }, undefined, scope.settlementPort);
      return { prepare: delegate.prepare, stream: delegate.stream, settleInvocation: delegate.settleInvocation! };
    } },
  });
  const port = createRouterModelInvokerPort({ ...router, async decide(input) {
    escaped = input.resolveJudgeAccounting;
    return router.decide(input);
  } }, { judgeAccountingOwnerFactory(bindingParent) {
    assert.equal(bindingParent.invocationId, "parent");
    return { resolve(execution) {
      return { settlementPort: { async record(identity, accounting) { stored.set(identity.invocationId, accounting); },
        async query(identity) {
          const accounting = stored.get(identity.invocationId);
          return !options.unknown && accounting ? { state: "settled", accounting } : { state: "unknown" };
        } }, async consumeAccounting(accounting, execution) {
          assert.equal(accounting.invocationId, execution.invocationId);
          await options.consume?.();
          consumed++;
        } };
    }, dispose() { disposed++; } };
  } });
  return { router, port, rows, stored, escaped: () => escaped!, child: () => child!,
    counts: () => ({ sends, consumed, disposed }) };
}
test("parent prepare awaits confirmed child consumer and original M13 sees one attempt", async () => {
  const entered = gate();
  const release = gate();
  const f = fixture({ consume: async () => { entered.release(); await release.wait; } });
  try {
    let finished = false;
    const preparing = f.port.prepare({ request, context: parent }).then(value => { finished = true; return value; });
    await entered.wait;
    assert.equal(finished, false);
    assert.deepEqual(f.counts(), { sends: 1, consumed: 0, disposed: 0 });
    assert.equal(f.rows.length, 1);
    assert.equal(f.rows[0]!.invocationId, f.child().invocationId);
    assert.notEqual(f.child().invocationId, parent.invocationId);
    assert.throws(() => f.escaped()({ ...f.child(), sessionId: "foreign" }), { code: "judge_accounting_scope_invalid" });
    release.release();
    await preparing;
    assert.deepEqual(f.counts(), { sends: 1, consumed: 1, disposed: 1 });
    assert.throws(() => f.escaped()(f.child()), { code: "judge_accounting_scope_invalid" });
  } finally { release.release(); await f.router.shutdown(); }
});
test("unknown original query prevents consumer and prepare success without resend", async () => {
  const f = fixture({ unknown: true });
  try {
    await assert.rejects(f.port.prepare({ request, context: parent }), { code: "JUDGE_ACCOUNTING_UNCONFIRMED" });
    assert.deepEqual(f.counts(), { sends: 1, consumed: 0, disposed: 1 });
  } finally { await f.router.shutdown(); }
});
test("missing native owner rejects before forExecution or send", async () => {
  const f = fixture();
  try {
    await assert.rejects(f.router.decide({ request, sessionId: "s", isMainAgent: true, execution: parent }),
      { code: "JUDGE_ACCOUNTING_OWNER_REQUIRED" });
    assert.equal(f.counts().sends, 0);
  } finally { await f.router.shutdown(); }
});
test("consumer failure retains its original object and is never retried", async () => {
  const failure = new Error("original consumer failed");
  const f = fixture({ consume: async () => { throw failure; } });
  try {
    await assert.rejects(f.port.prepare({ request, context: parent }), error => error === failure);
    assert.deepEqual(f.counts(), { sends: 1, consumed: 0, disposed: 1 });
  } finally { await f.router.shutdown(); }
});
