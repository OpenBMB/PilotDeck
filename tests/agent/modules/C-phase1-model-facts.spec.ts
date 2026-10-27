import assert from "node:assert/strict";
import test from "node:test";

import { createRouterModelInvokerPort } from "../../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelBudgetPort } from "../../../src/agent/modules/budget/hostModelBudgetPort.js";
import { createHostModelModule } from "../../../src/agent/modules/llm/hostModelModule.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { finalizeDefaultRequestContext } from "../../../src/agent/request/DefaultRequestPolicy.js";
import type { ModelExecutionContext } from "../../../src/agent/modules/protocol.js";
import type { AgentRouterRuntime } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { CanonicalModelRequest } from "../../../src/model/index.js";
import type { RouterDecision } from "../../../src/router/index.js";

const request: CanonicalModelRequest = { provider: "test", model: "model", messages: [] };
const decision: RouterDecision = {
  provider: "test", model: "model", scenarioType: "default", resolvedFrom: "scenario",
  isSubagent: false, orchestrating: false, mutations: {},
};

function context(signal: AbortSignal): ModelExecutionContext {
  return { sessionId: "session", turnId: "turn", runId: "run", abortSignal: signal };
}

test("Router prepare passes the original cancellation signal to routing", async () => {
  const controller = new AbortController();
  const router = {
    async decide(input) {
      assert.equal(input.abortSignal, controller.signal);
      return decision;
    },
  } satisfies Pick<AgentRouterRuntime, "decide">;
  const prepared = await createRouterModelInvokerPort(router as AgentRouterRuntime)
    .prepare({ request, context: context(controller.signal) });
  assert.equal(prepared.provider, "test");
});

test("pre-cancelled prepare admits neither routing nor materialization", async () => {
  const controller = new AbortController();
  controller.abort(new Error("cancelled before prepare"));
  const router = {
    async decide() { assert.fail("routing must not start"); },
    materializeRequest() { assert.fail("materialization must not start"); },
  } satisfies Pick<AgentRouterRuntime, "decide" | "materializeRequest">;
  await assert.rejects(createRouterModelInvokerPort(router as unknown as AgentRouterRuntime)
    .prepare({ request, context: context(controller.signal) }), /cancelled before prepare/);
});

test("cancellation during routing prevents materialization and invocation", async () => {
  const controller = new AbortController();
  const router = {
    async decide() {
      controller.abort(new Error("cancelled during routing"));
      return decision;
    },
    materializeRequest() { assert.fail("materialization must not start"); },
    async *execute() { assert.fail("execution must not start"); },
  } satisfies Pick<AgentRouterRuntime, "decide" | "materializeRequest" | "execute">;
  await assert.rejects(createRouterModelInvokerPort(router as unknown as AgentRouterRuntime)
    .prepare({ request, context: context(controller.signal) }), /cancelled during routing/);
});

test("cancellation during explicit materialization rejects the prepared invocation", async () => {
  const controller = new AbortController();
  const port = createRouterModelInvokerPort({} as AgentRouterRuntime, {
    materialize() {
      controller.abort(new Error("cancelled during materialization"));
      return request;
    },
  });
  await assert.rejects(port.prepare({ request, context: {
    ...context(controller.signal), modelOverride: { provider: "test", model: "model" },
  } }), /cancelled during materialization/);
});

test("host materialization passes the prepared signal and rejects a late cancelled response", async () => {
  const controller = new AbortController();
  const port = createHostModelInvokerPort(async call => {
    assert.equal(call.abortSignal, controller.signal);
    controller.abort(new Error("cancel materialization"));
    return { kind: "response", messageId: "response", inReplyTo: call.requestId, ok: true, payload: { request } };
  }, { methods: ["materialize_prepared_request"] });
  const prepared = await port.prepare({ request, context: context(controller.signal) });
  await assert.rejects(port.materializePreparedRequest!(prepared, request), /cancel materialization/);
});

for (const mode of ["throw", "failed-response", "missing-confirmation"] as const) {
  test(`host stream close exposes ${mode} rather than confirming cleanup`, async () => {
    const port = createHostModelInvokerPort(async call => {
      if (call.payload.operation === "close_stream") {
        if (mode === "throw") throw new Error("close disconnected");
        return { kind: "response", messageId: "closed", inReplyTo: call.requestId,
          ok: mode !== "failed-response", code: "CLOSE_FAILED", payload: {}, error: { message: "close failed" } };
      }
      return { kind: "response", messageId: "next", inReplyTo: call.requestId, ok: true,
        payload: { events: [{ type: "text_delta", text: "partial" }], done: false } };
    }, { methods: ["stream_next", "close_stream"] });
    const execution = context(new AbortController().signal);
    const prepared = await port.prepare({ request, context: execution });
    const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
    await iterator.next();
    await assert.rejects(iterator.return!(), /close disconnected|close failed|confirm closed/);
  });
}

test("host stream retains the primary failure together with cleanup failure", async () => {
  const primary = new Error("pull failed");
  const cleanup = new Error("close failed");
  const port = createHostModelInvokerPort(async call => {
    throw call.payload.operation === "close_stream" ? cleanup : primary;
  }, { methods: ["stream_next", "close_stream"] });
  const execution = context(new AbortController().signal);
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  await assert.rejects(iterator.next(), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, primary);
    assert.deepEqual(error.errors, [primary, cleanup]);
    return true;
  });
});

test("host materialization accepts a local prepared copy only in its original port", async () => {
  let materializations = 0;
  const client = async (call: Parameters<import("../../../src/agent/modules/llm/hostModelInvokerPort.js").HostModelModuleClient>[0]) => {
    materializations += 1;
    return { kind: "response" as const, messageId: "response", inReplyTo: call.requestId,
      ok: true, payload: { request } };
  };
  const port = createHostModelInvokerPort(client, { methods: ["materialize_prepared_request"] });
  const other = createHostModelInvokerPort(client, { methods: ["materialize_prepared_request"] });
  const prepared = await port.prepare({ request, context: context(new AbortController().signal) });
  await port.materializePreparedRequest!({ ...prepared }, request);
  assert.equal(materializations, 1);
  const invalidCapability = {
    code: "INVALID_MODEL_RESPONSE",
    message: "Prepared invocation does not match its original host capability.",
  };
  await assert.rejects(other.materializePreparedRequest!({ ...prepared }, request), invalidCapability);
  assert.equal(materializations, 1);
  await assert.rejects(port.materializePreparedRequest!(structuredClone(prepared), request), invalidCapability);
  assert.equal(materializations, 1);
});

test("expired operation deadline prevents Router prepare and host prepare", async () => {
  const execution = { ...context(new AbortController().signal), operationDeadline: "2000-01-01T00:00:00.000Z" };
  const router = createRouterModelInvokerPort({ async decide() { assert.fail("unexpected routing"); } } as unknown as AgentRouterRuntime);
  const host = createHostModelInvokerPort(async () => { assert.fail("unexpected host call"); }, { methods: ["prepare"] });
  for (const port of [router, host]) {
    await assert.rejects(port.prepare({ request, context: execution }), { code: "DEADLINE_EXCEEDED" });
  }
});

test("Router routing waits for deadline cancellation and drains before rejecting", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  let routeStarted!: () => void;
  const started = new Promise<void>(resolve => { routeStarted = resolve; });
  let drained = false;
  const router = createRouterModelInvokerPort({ async decide(input: Parameters<AgentRouterRuntime["decide"]>[0]) {
    const cancelled = new Promise<void>(resolve => input.abortSignal!.addEventListener("abort", () => resolve(), { once: true }));
    routeStarted();
    await cancelled;
    await new Promise<void>(resolve => setImmediate(resolve));
    drained = true;
    return decision;
  } } as unknown as AgentRouterRuntime);
  const preparing = assert.rejects(router.prepare({ request, context: {
    ...context(new AbortController().signal), operationDeadline: new Date(Date.now() + 60_000).toISOString(),
  } }), { code: "DEADLINE_EXCEEDED" });
  await started;
  t.mock.timers.tick(60_000);
  await preparing;
  assert.equal(drained, true);
});

test("host materialization consumes the original absolute deadline after a local copy", async t => {
  const keepAlive = setTimeout(() => {}, 1000);
  t.after(() => clearTimeout(keepAlive));
  let aborted = false;
  const port = createHostModelInvokerPort(async call => {
    await new Promise<void>(resolve => call.abortSignal!.addEventListener("abort", () => resolve(), { once: true }));
    aborted = true;
    return { kind: "response", messageId: "response", inReplyTo: call.requestId, ok: true, payload: { request } };
  }, { methods: ["materialize_prepared_request"] });
  const prepared = await port.prepare({ request, context: {
    ...context(new AbortController().signal), operationDeadline: new Date(Date.now() + 15).toISOString(),
  } });
  await assert.rejects(port.materializePreparedRequest!({ ...prepared }, request), { code: "DEADLINE_EXCEEDED" });
  assert.equal(aborted, true);
});

test("accounting stream enforces its original deadline and retains cleanup usage before release", async t => {
  const keepAlive = setTimeout(() => {}, 1000);
  t.after(() => clearTimeout(keepAlive));
  let drained = false;
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "test", model: "model" }; },
    async *stream({ context }) {
      try {
        yield { type: "text_delta", text: "partial" };
        await new Promise<void>(resolve => context.abortSignal!.addEventListener("abort", () => resolve(), { once: true }));
        yield { type: "text_delta", text: "late" };
      } finally {
        yield { type: "usage", usage: { inputTokens: 7, nativeCost: 0.04 } };
        drained = true;
      }
    },
  });
  const execution = { ...context(new AbortController().signal), invocationId: "deadline-call",
    operationDeadline: new Date(Date.now() + 20).toISOString() };
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  assert.equal((await iterator.next()).value.type, "text_delta");
  await assert.rejects(iterator.next(), { code: "DEADLINE_EXCEEDED" });
  assert.equal(drained, true);
  const settled = await port.settleInvocation!({ prepared, context: execution });
  assert.equal(settled?.attempts[0]?.status, "cancelled");
  assert.equal(settled?.attempts[0]?.usage?.inputTokens, 7);
  assert.equal(settled?.knownCostUsd, 0.04);
});

test("host deadline cancellation waits for close confirmation", async t => {
  const keepAlive = setTimeout(() => {}, 1000);
  t.after(() => clearTimeout(keepAlive));
  let closeStarted!: () => void;
  const started = new Promise<void>(resolve => { closeStarted = resolve; });
  let releaseClose!: () => void;
  const gate = new Promise<void>(resolve => { releaseClose = resolve; });
  const port = createHostModelInvokerPort(async call => {
    if (call.payload.operation === "close_stream") {
      assert.equal(call.abortSignal, undefined);
      closeStarted();
      await gate;
      return { kind: "response", messageId: "closed", inReplyTo: call.requestId, ok: true, payload: { closed: true } };
    }
    await new Promise<void>(resolve => call.abortSignal!.addEventListener("abort", () => resolve(), { once: true }));
    call.abortSignal!.throwIfAborted();
    throw new Error("unreachable");
  }, { methods: ["stream_next", "close_stream"] });
  const execution = { ...context(new AbortController().signal), operationDeadline: new Date(Date.now() + 20).toISOString() };
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  let finished = false;
  const pulling = assert.rejects(iterator.next(), { code: "DEADLINE_EXCEEDED" }).then(() => { finished = true; });
  await started;
  assert.equal(finished, false);
  releaseClose();
  await pulling;
});

test("accounting wrappers preserve the original host cancellation binding after prepare", async () => {
  const controller = new AbortController();
  const host = createHostModelInvokerPort(async () => { assert.fail("cancelled materialization must not start"); },
    { methods: ["materialize_prepared_request"] });
  const wrapped = withInvocationAccounting(host);
  const prepared = await wrapped.prepare({ request, context: {
    ...context(controller.signal), operationDeadline: new Date(Date.now() + 1000).toISOString(),
  } });
  controller.abort(new Error("cancel after prepare"));
  await assert.rejects(host.materializePreparedRequest!({ ...prepared }, request), /cancel after prepare/);
});

for (const mode of ["throw", "framing", "error", "empty", "invalid-usage"] as const) {
  test(`compatibility accounting retains unknown consumption for ${mode} without output`, async () => {
    let estimates = 0;
    const port = withInvocationAccounting({
      async prepare() { return { request, provider: "test", model: "model" }; },
      async *stream() {
        if (mode === "throw") throw new Error("local preparation failed");
        if (mode === "framing") {
          yield { type: "request_started", provider: "test", model: "model" };
          throw new Error("send did not start");
        }
        if (mode === "error") yield { type: "error", error: {
          provider: "test", protocol: "openai", code: "validation_error", message: "local validation failed", retryable: false,
        } };
        if (mode === "invalid-usage") yield { type: "usage", usage: { inputTokens: NaN, nativeCost: -1 } };
      },
    }, () => { estimates += 1; return 0.4; });
    const execution = { ...context(new AbortController().signal), invocationId: `unknown-${mode}` };
    const prepared = await port.prepare({ request, context: execution });
    const consume = async () => { for await (const _event of port.stream({ prepared, context: execution })) { /* drain */ } };
    if (mode === "throw" || mode === "framing") await assert.rejects(consume, /failed|did not start/);
    else await consume();
    const bill = await port.settleInvocation!({ prepared, context: execution });
    assert.equal(estimates, 0);
    assert.equal(bill?.attempts[0]?.usage, undefined);
    assert.equal(bill?.attempts[0]?.usageSource, "unknown");
    assert.equal(bill?.attempts[0]?.costUsd, undefined);
    assert.equal(bill?.attempts[0]?.costSource, "unknown");
  });
}

test("compatibility accounting estimates observed partial output after failure", async () => {
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "test", model: "model" }; },
    async *stream() {
      yield { type: "text_delta", text: "partial" };
      throw new Error("transport interrupted");
    },
  }, usage => { assert.ok(usage?.outputTokens); return 0.4; });
  const execution = { ...context(new AbortController().signal), invocationId: "partial-estimate" };
  const prepared = await port.prepare({ request, context: execution });
  await assert.rejects(async () => {
    for await (const _event of port.stream({ prepared, context: execution })) { /* drain */ }
  }, /transport interrupted/);
  const bill = await port.settleInvocation!({ prepared, context: execution });
  assert.equal(bill?.attempts[0]?.status, "failed");
  assert.equal(bill?.attempts[0]?.usageSource, "estimated");
  assert.equal(bill?.attempts[0]?.costSource, "compatibility_estimate");
  assert.equal(bill?.knownCostUsd, 0.4);
});

test("pre-cancelled method budget evaluation makes no module call", async () => {
  const controller = new AbortController();
  controller.abort(new Error("budget already cancelled"));
  const port = createHostModelBudgetPort(async () => { assert.fail("unexpected budget call"); },
    { runId: "run", operationId: "operation" }, ["evaluate_request_budget"]);
  await assert.rejects(port!.evaluateRequestBudget!(request, {
    signal: controller.signal, maxContextTokens: 100,
  }), /budget already cancelled/);
});

test("method budget cancellation rejects a late successful response", async () => {
  const controller = new AbortController();
  let calls = 0;
  const port = createHostModelBudgetPort(async call => {
    calls += 1;
    assert.equal("signal" in (call.payload.options as object), false);
    controller.abort(new Error("cancel while evaluating"));
    return { kind: "response", messageId: "budget", inReplyTo: call.requestId, ok: true,
      payload: { snapshot: { tokens: 1, maxContextTokens: 100, warningRatio: 0.8,
        blockingRatio: 1, ratio: 0.01, state: "ok" } } };
  }, { runId: "run", operationId: "operation" }, ["evaluate_request_budget"]);
  await assert.rejects(port!.evaluateRequestBudget!(request, {
    signal: controller.signal, maxContextTokens: 100,
  }), /cancel while evaluating/);
  assert.equal(calls, 1);
});

test("method budget evaluation retains its original signal when caller options change", async () => {
  const original = new AbortController();
  const replacement = new AbortController();
  const options = { signal: original.signal, maxContextTokens: 100 };
  const port = createHostModelBudgetPort(async call => {
    options.signal = replacement.signal;
    original.abort(new Error("original budget cancelled"));
    return { kind: "response", messageId: "budget", inReplyTo: call.requestId, ok: true,
      payload: { snapshot: { tokens: 1, maxContextTokens: 100, warningRatio: 0.8,
        blockingRatio: 1, ratio: 0.01, state: "ok" } } };
  }, { runId: "run", operationId: "operation" }, ["evaluate_request_budget"]);
  await assert.rejects(port!.evaluateRequestBudget!(request, options), /original budget cancelled/);
  assert.equal(replacement.signal.aborted, false);
});

test("compatibility accounting retains primary, cleanup and settlement failures", async () => {
  const primary = new Error("provider pull failed");
  const cleanup = new Error("provider cleanup failed");
  const settlement = new Error("provider settlement failed");
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "test", model: "model" }; },
    stream() {
      return { [Symbol.asyncIterator]() { return {
        async next() { throw primary; },
        async return() { throw cleanup; },
      }; } };
    },
    async settleInvocation() { throw settlement; },
  });
  const execution = context(new AbortController().signal);
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  await assert.rejects(iterator.next(), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, primary);
    assert.deepEqual(error.errors, [primary, cleanup, settlement]);
    return true;
  });
  await assert.rejects(port.settleInvocation!({ prepared, context: execution }), /must be closed/);
});

test("compatibility accounting preserves a lone original stream error", async () => {
  const primary = new Error("provider pull failed alone");
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "test", model: "model" }; },
    async *stream() { throw primary; },
  });
  const execution = context(new AbortController().signal);
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  await assert.rejects(iterator.next(), error => error === primary);
  const bill = await port.settleInvocation!({ prepared, context: execution });
  assert.equal(bill?.attempts[0]?.status, "failed");
  assert.equal(bill?.attempts[0]?.usageSource, "unknown");
});

test("compatibility accounting retains cleanup and settlement failures without a primary", async () => {
  const cleanup = new Error("provider cleanup failed");
  const settlement = new Error("provider settlement failed");
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "test", model: "model" }; },
    stream() {
      return { [Symbol.asyncIterator]() { return {
        async next() { return { done: false as const, value: { type: "usage" as const, usage: { nativeCost: 0.2 } } }; },
        async return() { throw cleanup; },
      }; } };
    },
    async settleInvocation() { throw settlement; },
  });
  const execution = context(new AbortController().signal);
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  await iterator.next();
  await assert.rejects(iterator.return!(), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, cleanup);
    assert.deepEqual(error.errors, [cleanup, settlement]);
    return true;
  });
});

test("compatibility accounting reports cleanup failure while retaining observed usage", async () => {
  const cleanup = new Error("provider cleanup failed");
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "test", model: "model" }; },
    stream() {
      return { [Symbol.asyncIterator]() { return {
        async next() { return { done: false as const, value: { type: "usage" as const, usage: { nativeCost: 0.2 } } }; },
        async return() { throw cleanup; },
      }; } };
    },
  });
  const execution = context(new AbortController().signal);
  const prepared = await port.prepare({ request, context: execution });
  const iterator = port.stream({ prepared, context: execution })[Symbol.asyncIterator]();
  await iterator.next();
  await assert.rejects(iterator.return!(), error => error === cleanup);
  const bill = await port.settleInvocation!({ prepared, context: execution });
  assert.equal(bill?.knownCostUsd, 0.2);
  assert.equal(bill?.attempts[0]?.status, "failed");
});

for (const cancelled of ["original", "execution"] as const) {
  test(`explicit materialization context preserves ${cancelled} cancellation`, async () => {
    const original = new AbortController();
    const execution = new AbortController();
    const port = createHostModelInvokerPort(async () => { assert.fail("unexpected materialization"); },
      { methods: ["materialize_prepared_request"] });
    const prepared = await port.prepare({ request, context: context(original.signal) });
    (cancelled === "original" ? original : execution).abort(new Error(`${cancelled} cancelled`));
    await assert.rejects(port.materializePreparedRequest!({ ...prepared }, request, context(execution.signal)),
      new RegExp(`${cancelled} cancelled`));
  });
}

test("explicit materialization context cannot replace the prepared scope", async () => {
  const port = createHostModelInvokerPort(async () => { assert.fail("unexpected materialization"); },
    { methods: ["materialize_prepared_request"] });
  const execution = context(new AbortController().signal);
  const prepared = await port.prepare({ request, context: execution });
  await assert.rejects(port.materializePreparedRequest!({ ...prepared }, request, { ...execution, runId: "other-run" }),
    /does not match.*scope/);
});

for (const earlier of ["original", "execution"] as const) {
  test(`explicit materialization context keeps the earlier ${earlier} deadline`, async t => {
    const keepAlive = setTimeout(() => {}, 1000);
    t.after(() => clearTimeout(keepAlive));
    const soon = new Date(Date.now() + 30).toISOString();
    const later = new Date(Date.now() + 60_000).toISOString();
    const port = createHostModelInvokerPort(async call => {
      assert.equal((call.payload.context as ModelExecutionContext).operationDeadline, soon);
      await new Promise<void>(resolve => call.abortSignal!.addEventListener("abort", () => resolve(), { once: true }));
      return { kind: "response", messageId: "materialized", inReplyTo: call.requestId, ok: true, payload: { request } };
    }, { methods: ["materialize_prepared_request"] });
    const execution = context(new AbortController().signal);
    const prepared = await port.prepare({ request, context: {
      ...execution, operationDeadline: earlier === "original" ? soon : later,
    } });
    await assert.rejects(port.materializePreparedRequest!({ ...prepared }, request, {
      ...execution, operationDeadline: earlier === "execution" ? soon : later,
    }), { code: "DEADLINE_EXCEEDED" });
  });
}

test("host model module forwards the approved optional execution context", async () => {
  const controller = new AbortController();
  const execution = { ...context(controller.signal), operationDeadline: new Date(Date.now() + 60_000).toISOString() };
  const prepared = { request, provider: "test", model: "model" };
  let calls = 0;
  const module = createHostModelModule({
    model: { async prepare() { return prepared; }, async *stream() {} },
    routing: {
      invalidateSticky() { return {}; },
      materializeRequest(candidate, candidateRequest, candidateContext) {
        calls += 1;
        assert.equal(candidate, prepared);
        assert.equal(candidateRequest, request);
        assert.equal(candidateContext, execution);
        return request;
      },
    },
  });
  await module.materializeRequest!(prepared, request, execution);
  await module.bindTurn!({ sessionId: "session", turnId: "turn" }).materializeRequest!(prepared, request, execution);
  assert.equal(calls, 2);
});

test("host materialization reaches the production dispatcher and module with its original scope", async () => {
  const controller = new AbortController();
  const operationDeadline = new Date(Date.now() + 60_000).toISOString();
  const execution = { ...context(controller.signal), operationId: "operation", operationDeadline };
  const permissionContext = createDefaultPermissionContext({ cwd: "/tmp", mode: "default", canPrompt: false });
  let materializations = 0;
  const module = createHostModelModule({
    model: {
      async prepare({ request }) { return { request, provider: "test", model: "model" }; },
      async *stream() { assert.fail("materialization must not generate"); },
    },
    routing: { materializeRequest(prepared, candidate, received) {
      materializations += 1;
      assert.equal(prepared.provider, "test");
      assert.equal(received?.runId, execution.runId);
      assert.equal(received?.operationId, execution.operationId);
      assert.equal(received?.operationDeadline, operationDeadline);
      assert.equal(received?.abortSignal, controller.signal);
      return { ...candidate, maxOutputTokens: 42 };
    } },
  });
  const dispatcher = createSidecarDefaultModuleDispatcher({
    steerCommit: new HostSteerCommit(undefined, message => message),
    config: { provider: "test", model: "model", cwd: "/tmp", permissionMode: "default", permissionContext },
    input: { turn: { sessionId: "session", turnId: "turn", messages: [] },
      execution: { abortSignal: controller.signal, identity: { runId: "run", operationId: "operation", operationDeadline } } },
    checkpoint: new HostToolCheckpoint({}), capabilityResultObserver: { onCapabilityResults: async () => undefined },
    planTodoHandler: async () => ({}),
    modules: {
      requestPolicy: { finalize: finalizeDefaultRequestContext }, model: module,
      capability: {
        execution: { list: () => [], execute: async () => { throw new Error("unused"); } } as never,
        runtimeContext: { bindTurn: () => ({ permissionContext: () => permissionContext,
          toolRuntimeContext: () => ({} as never), executionContext: () => execution,
          contextIdentity: source => ({ ...(source ?? {}) }) }) },
      },
    },
  });
  const port = createHostModelInvokerPort(async call => ({
    kind: "response", messageId: "response", inReplyTo: call.requestId, ok: true,
    payload: await dispatcher.handlers.model!({ ...call, kind: "request", messageId: "call", method: "module_call" }),
  }), { methods: ["prepare", "materialize_prepared_request"] });
  try {
    const prepared = await port.prepare({ request, context: execution });
    const materialized = await port.materializePreparedRequest!({ ...prepared }, request, execution);
    assert.equal(materialized.maxOutputTokens, 42);
    assert.equal(materializations, 1);
  } finally { await dispatcher.dispose(); }
});

test("compatibility pricing failure preserves reported usage with unknown cost", async () => {
  const failure = new Error("pricing unavailable");
  const port = withInvocationAccounting({
    async prepare() { return { request, provider: "test", model: "model" }; },
    async *stream() {
      yield { type: "usage", usage: { inputTokens: 7, outputTokens: 2, totalTokens: 9 } };
      yield { type: "text_delta", text: "done" };
    },
  }, () => { throw failure; });
  const execution = context(new AbortController().signal);
  const prepared = await port.prepare({ request, context: execution });
  await assert.rejects(async () => {
    for await (const _event of port.stream({ prepared, context: execution })) { /* drain */ }
  }, error => error === failure);
  const bill = await port.settleInvocation!({ prepared, context: execution });
  assert.equal(bill?.attempts[0]?.status, "completed");
  assert.deepEqual(bill?.attempts[0]?.usage, { inputTokens: 7, outputTokens: 2, totalTokens: 9 });
  assert.equal(bill?.attempts[0]?.usageSource, "provider");
  assert.equal(bill?.attempts[0]?.costUsd, undefined);
  assert.equal(bill?.attempts[0]?.costSource, "unknown");
  assert.deepEqual(await port.settleInvocation!({ prepared, context: execution }), bill);
});

test("prepared host identity and cancellation cannot be changed by mutating the caller context", async () => {
  const original = new AbortController();
  const replacement = new AbortController();
  const originalDeadline = new Date(Date.now() + 60_000).toISOString();
  const execution = { ...context(original.signal), operationDeadline: originalDeadline };
  let calls = 0;
  const port = createHostModelInvokerPort(async call => {
    calls += 1;
    assert.equal(call.runId, "run");
    const received = call.payload.context as ModelExecutionContext;
    assert.equal(received.operationDeadline, originalDeadline);
    assert.equal(call.abortSignal?.aborted, false);
    original.abort(new Error("original cancelled after context mutation"));
    assert.equal(call.abortSignal?.aborted, true);
    return { kind: "response", messageId: "response", inReplyTo: call.requestId, ok: true, payload: { request } };
  }, { methods: ["materialize_prepared_request"] });
  const prepared = await port.prepare({ request, context: execution });
  execution.runId = "changed-run";
  execution.abortSignal = replacement.signal;
  execution.operationDeadline = new Date(Date.now() + 120_000).toISOString();
  await assert.rejects(port.materializePreparedRequest!({ ...prepared }, request), /original cancelled after context mutation/);
  assert.equal(calls, 1);
});
