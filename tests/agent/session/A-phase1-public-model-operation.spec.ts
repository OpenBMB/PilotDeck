import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPublicModelOperation, type PublicModelOperationContext } from "../../../src/agent/session/PublicModelOperation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { withInvocationAccounting, modelInvocationIdentityFromContext } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { PublicModelOperationScope } from "../../../src/composition/activeRuntimeModelPorts.js";
import { validatePublicModelAdmission, type AgentTranscriptEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import { validateSessionEventLog } from "../../../src/session/events/SessionEventLogValidation.js";
import { AGENT_TRANSCRIPT_PROJECTION_NAMES, createAgentTranscriptProjectionRegistry } from "../../../src/session/projection/AgentTranscriptProjections.js";
import { createPublicModelInvokerPort } from "../../../src/agent/modules/llm/publicModelInvokerAdapter.js";
import { finalizeModelInvocation, streamModelInvocation } from "../../../src/agent/modules/llm/modelInvocationStream.js";
import { createModelRuntime, parseModelConfig } from "../../../src/model/index.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { open, promise };
}
const request = { provider: "p", model: "m", messages: [] };
type Phase = "metadata" | "start" | "stream" | "settlement" | "consumer" | "terminal" | "flush";
async function fixture(t: TestContext, phase?: Phase, failure?: Phase | "restore" | "sink" | "close" | "queryCapability" | "commitCapability" | "consumerCapability") {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-public-operation-"));
  const entered = gate(), release = gate();
  const originalError = new Error(`original ${failure}`);
  const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
  const contexts: PublicModelOperationContext[] = [];
  const order: string[] = [];
  let sends = 0, consumed = 0, closed = 0;
  const wait = async (at: Phase) => {
    order.push(at);
    if (phase === at) { entered.open(); await release.promise; }
    if (failure === at) throw originalError;
  };
  const operation = createPublicModelOperation({ projectRoot: root, projectKey: "project-key",
    async createStorage(context) {
      contexts.push(context);
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId });
      storages.push(storage);
      const restore = storage.restore.bind(storage);
      storage.restore = async () => { if (failure === "restore") throw originalError; return restore(); };
      const metadata = storage.transcript.recordSessionMetadata.bind(storage.transcript);
      storage.transcript.recordSessionMetadata = async (...args) => { await wait("metadata"); await metadata(...args); };
      if (failure === "queryCapability") Object.defineProperty(storage.transcript, "queryInvocationAccounting", { value: undefined });
      if (failure === "commitCapability") Object.defineProperty(storage.transcript, "queryCommitEntries", { value: undefined });
      const terminal = storage.transcript.recordTurnResult.bind(storage.transcript);
      storage.transcript.recordTurnResult = async (...args) => { await wait("terminal"); await terminal(...args); };
      const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
      storage.transcript.recordSessionEvent = async (...args) => {
        if (args[2].type === "turn_started") await wait("start");
        if (args[2].type === "model_invocation_settled") await wait("settlement");
        await record(...args);
      };
      const dispose = storage.dispose.bind(storage);
      storage.dispose = async () => { order.push("close"); closed++; await dispose(); if (failure === "close") throw originalError; };
      return storage;
    },
    createObservationSink() {
      if (failure === "sink") throw originalError;
      const sink = { emit() {}, async deliver(record: { name: string }) {
        assert.equal(record.name, "model.public.completed");
        await wait("consumer"); consumed++;
      }, async flush() { await wait("flush"); } };
      if (failure === "consumerCapability") return { ...sink, deliver: undefined } as never;
      return sink;
    },
    createModelPort(context) {
      order.push("modelFactory");
      return withInvocationAccounting({
        preparedUsageModes: ["snapshot", "delta"],
        async prepare(input) { return { provider: "p", model: "m", request: input.request }; },
        async *stream() {
          sends++;
          try { await wait("stream"); yield { type: "text_delta", text: "result" }; }
          finally { order.push("cleanup"); yield { type: "usage", usage: { inputTokens: 3, outputTokens: 1 } }; }
        },
        async settleInvocation(input) { return { invocationId: input.context.invocationId!, coverage: "attempts", knownCostUsd: 0.25,
          attempts: [{ attemptId: "attempt", provider: "p", model: "m", status: "completed", usage: { inputTokens: 3, outputTokens: 1 },
            usageSource: "provider", costUsd: 0.25, costSource: "provider_reported" }] }; },
        consumeAccounting: context.consumeAccounting,
      }, undefined, context.settlementPort);
    },
  });
  t.after(async () => { release.open(); for (const storage of storages) {
    try { await storage.dispose(); } catch { /* The fixture deliberately injects the original close failure. */ }
  } await rm(root, { recursive: true, force: true }); });
  const input = { projectRoot: root, profileId: "profile", requestId: "client-request", operation: "model_stream" as const,
    principal: { pilotDeckUserId: "user", tenantId: "tenant", actorUserId: "actor", agentId: "agent" } };
  return { operation, input, root, entered, release, originalError, contexts, storages, order,
    counts: () => ({ sends, consumed, closed }) };
}
async function execute(scope: PublicModelOperationScope) {
  const prepared = await scope.modelPort.prepare({ request, context: scope.execution });
  for await (const _event of scope.modelPort.stream({ prepared, context: scope.execution })) {}
}

test("public admission confirms metadata and turn before model work, then cold queries original owner", async t => {
  const f = await fixture(t);
  for (let index = 0; index < 2; index++) await f.operation(f.input, execute);
  assert.deepEqual(f.counts(), { sends: 2, consumed: 2, closed: 2 });
  assert.notEqual(f.contexts[0]!.execution.sessionId, f.contexts[1]!.execution.sessionId);
  assert.notEqual(f.contexts[0]!.execution.invocationId, f.contexts[1]!.execution.invocationId);
  assert.ok(f.order.indexOf("metadata") < f.order.indexOf("start"));
  assert.ok(f.order.indexOf("start") < f.order.indexOf("modelFactory"));
  assert.ok(f.order.indexOf("cleanup") < f.order.indexOf("settlement"));
  assert.ok(f.order.indexOf("consumer") < f.order.indexOf("close"));
  assert.ok(f.order.indexOf("consumer") < f.order.indexOf("terminal"));
  assert.ok(f.order.indexOf("terminal") < f.order.indexOf("flush"));
  for (const context of f.contexts) {
    const cold = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: context.execution.sessionId });
    try {
      await cold.restore();
      const entries = (await cold.persistence.load()).entries;
      const metadata = entries.find(entry => entry.type === "session_metadata");
      assert.equal(metadata?.type, "session_metadata");
      if (metadata?.type === "session_metadata") assert.deepEqual(metadata.metadata.publicModelAdmission,
        { version: 1, profileId: "profile", projectKey: "project-key", requestId: "client-request", operation: "model_stream", principal: f.input.principal });
      assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
      const accounting = await cold.transcript.queryInvocationAccounting!(modelInvocationIdentityFromContext(context.execution));
      assert.equal(accounting.state, "settled");
      if (accounting.state === "settled") assert.equal(accounting.accounting.knownCostUsd, 0.25);
    } finally { await cold.dispose(); }
  }
});

for (const phase of ["metadata", "start", "stream", "settlement", "consumer", "terminal", "flush"] as const) {
  test(`public operation waits for ${phase} before close`, async t => {
    const f = await fixture(t, phase);
    let completed = false;
    const running = f.operation(f.input, execute).then(() => { completed = true; });
    await f.entered.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(completed, false); assert.equal(f.counts().closed, 0);
    if (phase === "metadata" || phase === "start") assert.equal(f.counts().sends, 0);
    f.release.open(); await running;
    assert.equal(f.counts().closed, 1);
  });
}

for (const failure of ["restore", "metadata", "start", "sink", "queryCapability", "commitCapability", "consumerCapability"] as const) {
  test(`public half-admission ${failure} failure never runs callback or sends`, async t => {
    const f = await fixture(t, undefined, failure);
    let callbacks = 0;
    await assert.rejects(f.operation(f.input, async scope => { callbacks++; await execute(scope); }), error =>
      error === f.originalError || (error as Error).cause === f.originalError
      || (error as { code?: string }).code === "PUBLIC_MODEL_OPERATION_UNAVAILABLE");
    assert.equal(callbacks, 0); assert.equal(f.counts().sends, 0); assert.equal(f.counts().closed, 1);
  });
}

for (const phase of ["stream", "settlement", "consumer"] as const) {
test(`public cancellation during pending ${phase} waits cleanup, settlement and strict consumer`, async t => {
  const f = await fixture(t, phase);
  const controller = new AbortController(), reason = new Error("original disconnect");
  const running = f.operation({ ...f.input, signal: controller.signal }, execute).then(() => undefined, error => error);
  await f.entered.promise;
  controller.abort(reason);
  assert.equal(f.contexts[0]!.execution.abortSignal?.reason, reason);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(f.counts().closed, 0);
  f.release.open();
  assert.equal(await running, reason);
  assert.deepEqual(f.counts(), { sends: 1, consumed: 1, closed: 1 });
  assert.ok(f.order.indexOf("cleanup") < f.order.indexOf("settlement"));
});
}

test("public operation rejects foreign identity and expired scope without sending", async t => {
  const f = await fixture(t);
  let expired!: PublicModelOperationScope;
  await assert.rejects(f.operation(f.input, async scope => {
    expired = scope;
    await scope.modelPort.prepare({ request, context: { ...scope.execution, operationId: "foreign" } });
  }), /another admitted operation/);
  await assert.rejects(expired.modelPort.prepare({ request, context: expired.execution }), /no longer accepts/);
  assert.equal(f.counts().sends, 0);
});

test("public metadata remains optional for old records and validates its closed whitelist", () => {
  const metadata = { version: 1, profileId: "profile", projectKey: "key", requestId: "request", operation: "model_stream",
    principal: { pilotDeckUserId: "user", tenantId: "tenant", actorUserId: "actor" } };
  validatePublicModelAdmission(metadata);
  validatePublicModelAdmission({ ...metadata, principal: { ...metadata.principal, agentId: "agent" } });
  for (const value of [{ ...metadata, version: 2 }, { ...metadata, secret: "extra" },
    { ...metadata, principal: { ...metadata.principal, credential: "extra" } },
    { ...metadata, principal: { ...metadata.principal, agentId: "" } }]) assert.throws(() => validatePublicModelAdmission(value));
  const entry = (value: unknown) => ({ sessionId: "s", turnId: "t", sequence: 1, createdAt: "2026-10-20T00:00:00Z",
    type: "session_metadata", metadata: value }) as AgentTranscriptEntry;
  validateSessionEventLog([entry({ title: "old" })]);
  validateSessionEventLog([entry({ publicModelAdmission: metadata })]);
  assert.throws(() => validateSessionEventLog([entry({ publicModelAdmission: { ...metadata, operation: "other" } })]));
  const codec = createAgentTranscriptProjectionRegistry().resolve(AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata)!.checkpoint!;
  assert.deepEqual(codec.decode({ title: "old" }), { title: "old" });
  assert.deepEqual(codec.decode({ publicModelAdmission: metadata }), { publicModelAdmission: metadata });
  assert.throws(() => codec.decode({ publicModelAdmission: { ...metadata, version: 2 } }));
});

test("public same invocation finalization consumes once while late duplicates retain original bill", async t => {
  const f = await fixture(t);
  await f.operation(f.input, async scope => {
    const port = scope.modelPort;
    const input = { request, context: scope.execution };
    const prepared = await port.prepare(input);
    for await (const _event of port.stream({ prepared, context: scope.execution })) {}
    const accounting = await port.settleInvocation!({ prepared, context: scope.execution });
    assert.ok(accounting);
    await port.consumeAccounting!(accounting, scope.execution);
    await port.consumeAccounting!(structuredClone(accounting), scope.execution);
    assert.deepEqual(await port.queryInvocationAccounting!(modelInvocationIdentityFromContext(scope.execution)), { state: "settled", accounting });
  });
  assert.deepEqual(f.counts(), { sends: 1, consumed: 1, closed: 1 });
  assert.equal(f.order.filter(item => item === "settlement").length, 1);
});

for (const failure of ["stream", "settlement", "consumer", "terminal", "flush", "close"] as const) {
  test(`public ${failure} failure preserves original error and still closes storage`, async t => {
    const f = await fixture(t, undefined, failure);
    await assert.rejects(f.operation(f.input, execute), error => {
      if (failure === "terminal") return (error as Error).cause === f.originalError;
      if (failure !== "settlement") return error === f.originalError;
      assert.ok(error instanceof AggregateError);
      assert.equal(error.errors[0], f.originalError);
      assert.equal(error.cause, f.originalError);
      assert.equal(error.errors[1]?.code, "PUBLIC_MODEL_OPERATION_UNAVAILABLE");
      return true;
    });
    assert.equal(f.counts().closed, 1);
    assert.equal(f.counts().sends, 1);
    if (failure === "stream") assert.equal(f.counts().consumed, 1);
  });
}

test("public callback error and close error remain distinct original objects", async t => {
  const f = await fixture(t, undefined, "close");
  const primary = new Error("original callback");
  await assert.rejects(f.operation(f.input, async () => { throw primary; }), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [primary, f.originalError]);
    assert.equal(error.cause, primary);
    return true;
  });
  assert.equal(f.counts().sends, 0);
});

test("public early return drains cleanup yields and does not write a success terminal", async t => {
  const f = await fixture(t);
  await assert.rejects(f.operation(f.input, async scope => {
    const prepared = await scope.modelPort.prepare({ request, context: scope.execution });
    const iterator = scope.modelPort.stream({ prepared, context: scope.execution })[Symbol.asyncIterator]();
    await iterator.next();
    await iterator.return?.();
  }), error => error === "public_model_stream_closed");
  assert.deepEqual(f.counts(), { sends: 1, consumed: 1, closed: 1 });
  const cold = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: f.contexts[0]!.execution.sessionId });
  try {
    await cold.restore();
    const terminal = (await cold.persistence.load()).entries.find(entry => entry.type === "turn_result");
    assert.equal(terminal?.type, "turn_result");
    if (terminal?.type === "turn_result") assert.equal(terminal.result.type, "aborted");
  } finally { await cold.dispose(); }
});

test("public native admission joins direct parser, M13, prepare-only and cold metadata without routing", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-public-native-"));
  let sends = 0, consumed = 0;
  const raw: InvocationLogRecord[] = [];
  const identities: PublicModelOperationContext[] = [];
  const model = createModelRuntime(parseModelConfig({ providers: { p: { protocol: "openai", url: "https://fixture.test/v1",
    apiKey: "fixture", models: { m: {} } } } }), { fetch: async () => {
    sends++;
    return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "result" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4, cost: 0.25 } }), {
      headers: { "content-type": "application/json" },
    });
  } });
  const router = createRouterRuntime({ enabled: true, stats: { enabled: true, filePath: join(root, "stats.json") } }, { modelRuntime: model });
  t.after(async () => { await router.shutdown(); await rm(root, { recursive: true, force: true }); });
  const operation = createPublicModelOperation({ projectRoot: root, projectKey: "native-key",
    createStorage(context) {
      identities.push(context);
      return createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId });
    },
    createObservationSink() { return { emit() {}, deliver(record) {
      assert.equal(record.name, "model.public.completed"); consumed++;
    }, async flush() {} }; },
    createModelPort(context) {
      const port = createPublicModelInvokerPort(model, { settlementPort: context.settlementPort,
        consumeAccounting: context.consumeAccounting, projectPath: root, purpose: context.admission.operation,
        observeAttempt: (attempt, execution) => router.observeModelAttempt(attempt, execution,
          { projectPath: root, caller: "public_model", purpose: context.admission.operation }),
      });
      const execution = (original: Parameters<typeof port.prepare>[0]["context"]) => ({ ...original,
        workspaceId: "native-workspace", invocationLogSink: { stage() {}, async append(record: InvocationLogRecord) { raw.push(record); } } });
      return { ...port,
        prepare: input => port.prepare({ ...input, context: execution(input.context) }),
        stream: input => port.stream({ ...input, context: execution(input.context) }),
        settleInvocation: input => port.settleInvocation!({ ...input, context: execution(input.context) }),
      };
    },
  });
  const admission = { projectRoot: root, profileId: "profile", requestId: "same-request", operation: "model_stream" as const,
    principal: { pilotDeckUserId: "user", tenantId: "tenant", actorUserId: "actor", agentId: "agent" } };
  for (const kind of ["model_prepare", "model_stream"] as const) {
    await operation({ ...admission, operation: kind }, async scope => {
      if (kind === "model_prepare") {
        const prepared = await scope.modelPort.prepare({ request, context: scope.execution });
        const accounting = await finalizeModelInvocation({ modelPort: scope.modelPort, prepared, context: scope.execution });
        assert.deepEqual(accounting.attempts, []);
        assert.equal("usage" in accounting, false);
        assert.equal(sends, 0);
      } else {
        const events = [];
        for await (const event of streamModelInvocation({ modelPort: scope.modelPort, context: scope.execution,
          request: { ...request, stream: false } })) events.push(event);
        assert.ok(events.some(event => event.type === "text_delta"));
      }
    });
  }
  await operation({ ...admission, operation: "model_prepare" }, async scope => {
    await scope.modelPort.prepare({ request, context: scope.execution });
  });
  assert.equal(sends, 1); assert.equal(consumed, 3);
  assert.equal(raw.length, 1); assert.equal(raw[0]!.caller, "public_model"); assert.equal(raw[0]!.purpose, "model_stream");
  for (const context of identities) {
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId });
    try {
      await cold.restore();
      const entries = (await cold.persistence.load()).entries;
      const metadata = entries.find(entry => entry.type === "session_metadata");
      if (metadata?.type !== "session_metadata") assert.fail("Original admission metadata missing");
      assert.equal(metadata.metadata.publicModelAdmission?.operation, context.admission.operation);
      assert.deepEqual(metadata.metadata.publicModelAdmission?.principal, admission.principal);
      const confirmed = await cold.transcript.queryInvocationAccounting!(modelInvocationIdentityFromContext(context.execution));
      assert.equal(confirmed.state, "settled");
      if (confirmed.state === "settled") {
        assert.equal(confirmed.accounting.attempts.length, context.admission.operation === "model_prepare" ? 0 : 1);
        assert.equal(confirmed.accounting.knownCostUsd, context.admission.operation === "model_prepare" ? 0 : 0.25);
      }
      const rows = router.stats.sessionSnapshot!(context.execution.sessionId)?.requestLog ?? [];
      assert.equal(rows.length, context.admission.operation === "model_prepare" ? 0 : 1);
      if (rows.length) assert.equal(rows[0]!.invocationId, context.execution.invocationId);
    } finally { await cold.dispose(); }
  }
});
