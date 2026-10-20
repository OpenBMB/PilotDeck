import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { createPublicModelInvokerPort } from "../../../src/agent/modules/llm/publicModelInvokerAdapter.js";
import { finalizeModelInvocation, streamModelInvocation } from "../../../src/agent/modules/llm/modelInvocationStream.js";
import { createModelRuntime, parseModelConfig } from "../../../src/model/index.js";
import type { ModelRuntime } from "../../../src/model/ModelRuntime.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { modelInvocationIdentityFromContext } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { ModelExecutionContext } from "../../../src/agent/modules/protocol.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";
import type { ModelAttemptAccounting } from "../../../src/model/protocol/accounting.js";
import { createPublicModelOperation } from "../../../src/agent/session/PublicModelOperation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { TokenStatsCollector } from "../../../src/router/stats/TokenStatsCollector.js";

const request = { provider: "p", model: "m", messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "original" }] }], stream: true };
const config = parseModelConfig({ providers: { p: { protocol: "openai", url: "https://fixture.test/v1", apiKey: "fixture", models: { m: {} } } } });
function context(id = "invocation"): ModelExecutionContext {
  return { sessionId: "public-session", turnId: "public-turn", runId: "public-run", operationId: "public-operation",
    invocationId: id, workspaceId: "project", invocationLogSink: { stage() {}, async append() {} } };
}
async function collect(stream: AsyncIterable<unknown>) { const events = []; for await (const event of stream) events.push(event); return events; }
function gate() { let open!: () => void; const promise = new Promise<void>(resolve => { open = resolve; }); return { open, promise }; }
function fixture(model: ModelRuntime, consume?: () => Promise<void>) {
  const recorder = new AgentSessionEventRecorder(new InMemoryTranscriptWriter());
  let observed = 0, consumed = 0, records = 0;
  const port = createPublicModelInvokerPort(model, {
    projectPath: "/project",
    settlementPort: { async record(...args) { records++; await recorder.recordModelInvocationSettlement(...args); }, query: recorder.queryModelInvocationSettlement.bind(recorder) },
    observeAttempt(attempt) { observed++; return attempt; },
    async consumeAccounting() { await consume?.(); consumed++; },
  });
  return { port, recorder, counts: () => ({ observed, consumed, records }) };
}

test("prepare-only settles proven empty attempts with no provider/M13 and consumes once", async () => {
  let sends = 0;
  const model = createModelRuntime(config, { fetch: async () => { sends++; throw new Error("unexpected send"); } });
  const f = fixture(model), execution = context();
  const prepared = await f.port.prepare({ request, context: execution });
  const accounting = await finalizeModelInvocation({ modelPort: f.port, prepared, context: execution });
  assert.deepEqual(accounting, { invocationId: execution.invocationId, coverage: "attempts", attempts: [], knownCostUsd: 0 });
  await finalizeModelInvocation({ modelPort: f.port, prepared, context: execution });
  assert.equal(sends, 0);
  assert.deepEqual(f.counts(), { observed: 0, consumed: 1, records: 1 });
  await assert.rejects(collect(f.port.stream({ prepared, context: execution })), { code: "public_model_already_started" });
});

test("native direct stream preserves request and retry contract, raw public identity and original cold accounting", async () => {
  const root = await mkdtemp(join(tmpdir(), "C-public-model-"));
  const raw: InvocationLogRecord[] = [];
  let sends = 0, consumed = 0;
  const model = createModelRuntime(config, { fetch: async (_url, init) => {
    sends++;
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "m");
    assert.deepEqual(body.messages, [{ role: "user", content: "original" }]);
    return new Response(JSON.stringify({ id: "original-provider-id", choices: [{ message: { role: "assistant", content: "answer" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: 0.25 } }), { headers: { "content-type": "application/json" } });
  } });
  const statsPath = join(root, "stats.json");
  const router = createRouterRuntime({ enabled: false, stats: { enabled: true, filePath: statsPath } }, { modelRuntime: model });
  const path = join(root, "transcript.jsonl");
  const writer = new JsonlTranscriptWriter({ path });
  try {
    const recorder = new AgentSessionEventRecorder(writer), execution = context();
    execution.invocationLogSink = { stage() {}, async append(record) { raw.push(record); } };
    const port = createPublicModelInvokerPort(model, { projectPath: root,
      settlementPort: { record: recorder.recordModelInvocationSettlement.bind(recorder), query: recorder.queryModelInvocationSettlement.bind(recorder) },
      observeAttempt: (attempt, ctx) => router.observeModelAttempt(attempt, ctx, { projectPath: root, caller: "public_model", purpose: "model_stream" }),
      async consumeAccounting(accounting) { consumed++; assert.equal(accounting.attempts.length, 1); },
    });
    const events = await collect(streamModelInvocation({ modelPort: port, request, context: execution }));
    assert.ok(events.length > 0);
    assert.equal(sends, 1); assert.equal(consumed, 1);
    assert.equal(raw.length, 1); assert.equal(raw[0]!.caller, "public_model"); assert.equal(raw[0]!.purpose, "model_stream");
    assert.equal(raw[0]!.logicalCallId, execution.invocationId);
    const identity = modelInvocationIdentityFromContext(execution);
    const accounting = await recorder.queryModelInvocationSettlement(identity);
    assert.equal(accounting.state, "settled");
    if (accounting.state === "settled") {
      assert.equal(accounting.accounting.knownCostUsd, 0.25);
      assert.equal(accounting.accounting.attempts[0]!.usage?.totalTokens, 9);
    }
    await writer.close();
    const cold = new JsonlTranscriptWriter({ path });
    try { assert.deepEqual(await cold.queryInvocationAccounting(identity), accounting); }
    finally { await cold.close(); }
    await router.stats.flush();
    const journal = (await readFile(statsPath.replace(/\.json$/, ".jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(journal.length, 1); assert.equal(journal[0].caller, "public_model"); assert.equal(journal[0].purpose, "model_stream");
    assert.equal(journal[0].invocationId, execution.invocationId);
    const live = router.stats.sessionSnapshot!(execution.sessionId);
    const coldStats = new TokenStatsCollector({ enabled: true, filePath: statsPath });
    try {
      assert.deepEqual(coldStats.sessionSnapshot(execution.sessionId), JSON.parse(JSON.stringify(live)));
      assert.equal(live!.aggregate.totalRequests, 1);
      assert.equal(live!.aggregate.totalCost, 0.25);
    } finally { coldStats.dispose(); }
  } finally { await writer.close(); await router.shutdown(); await rm(root, { recursive: true, force: true }); }
});

test("stats explicit false or absent stays off; enabled routing keeps the original collector", async () => {
  const root = await mkdtemp(join(tmpdir(), "C-public-stats-config-"));
  const model = createModelRuntime(config, { fetch: async () => new Response(JSON.stringify({
    choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  }), { headers: { "content-type": "application/json" } }) });
  try {
    for (const [index, stats] of [undefined, { enabled: false }, { enabled: true }].entries()) {
      const filePath = join(root, String(index), "stats.json");
      const router = createRouterRuntime({ enabled: true, ...(stats ? { stats: { ...stats, filePath } } : {}) }, { modelRuntime: model });
      try {
        const execution = context(`invocation-${index}`);
        const recorder = new AgentSessionEventRecorder(new InMemoryTranscriptWriter());
        const port = createPublicModelInvokerPort(model, { projectPath: root,
          settlementPort: { record: recorder.recordModelInvocationSettlement.bind(recorder), query: recorder.queryModelInvocationSettlement.bind(recorder) },
          observeAttempt: (attempt, ctx) => router.observeModelAttempt(attempt, ctx, { projectPath: root, caller: "public_model", purpose: "model_stream" }),
          async consumeAccounting() {},
        });
        await collect(streamModelInvocation({ modelPort: port, request, context: execution }));
        assert.equal(router.stats.sessionSnapshot!(execution.sessionId)?.aggregate.totalRequests, stats?.enabled ? 1 : undefined);
        // A regular routed attempt still reaches that same collector once.
        await collect(router.execute({ provider: "p", model: "m", scenarioType: "explicit", resolvedFrom: "explicit",
          isSubagent: false, orchestrating: false, mutations: {} }, request,
        { sessionId: "regular-session", turnId: "turn", logicalCallId: "regular-call" }));
        assert.equal(router.stats.sessionSnapshot!("regular-session")?.aggregate.totalRequests, stats?.enabled ? 1 : undefined);
      } finally { await router.shutdown(); }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const abort of [false, true]) {
  test(`direct stream waits for finally-yield drain and strict consumer abort=${abort}`, async () => {
    const drain = gate(), entered = gate(), consumer = gate(), consuming = gate();
    const controller = new AbortController(), reason = new Error("original public abort");
    const fact: ModelAttemptAccounting = { attemptId: "original-attempt", provider: "p", model: "m", status: "cancelled", usageSource: "unknown", costSource: "unknown" };
    const model = { ...createModelRuntime(config), async *stream(_request, options) {
      try { yield { type: "text_delta" as const, text: "first" }; }
      finally {
        entered.open(); await drain.promise;
        yield { type: "message_end" as const, finishReason: "stop" as const };
        options?.onTransportAccounting?.([fact]);
      }
    } } satisfies ModelRuntime;
    const f = fixture(model, async () => { consuming.open(); await consumer.promise; });
    const execution = { ...context(), abortSignal: controller.signal };
    const iterator = streamModelInvocation({ modelPort: f.port, request, context: execution })[Symbol.asyncIterator]();
    await iterator.next();
    if (abort) controller.abort(reason);
    const running = abort ? iterator.next() : iterator.return!();
    const outcome = running.then(() => undefined, error => error);
    await entered.promise;
    assert.deepEqual(f.counts(), { observed: 0, consumed: 0, records: 0 });
    drain.open(); await consuming.promise;
    assert.deepEqual(f.counts(), { observed: 1, consumed: 0, records: 1 });
    consumer.open();
    assert.equal(await outcome, abort ? reason : undefined);
    const found = await f.recorder.queryModelInvocationSettlement(modelInvocationIdentityFromContext(execution));
    assert.equal(found.state, "settled");
    if (found.state === "settled") {
      assert.equal(found.accounting.attempts[0]!.attemptId, fact.attemptId);
      assert.equal(found.accounting.attempts[0]!.usage, undefined);
      assert.equal(found.accounting.completeness?.unknownUsageCount, 1);
    }
  });
}

test("provider callback duplicates do not duplicate M13; conflicts and missing facts remain failures", async () => {
  for (const mode of ["duplicate", "conflict", "missing"] as const) {
    const fact: ModelAttemptAccounting = { attemptId: "attempt", provider: "p", model: "m", status: "completed", usageSource: "unknown", costSource: "unknown" };
    const model = { ...createModelRuntime(config), async *stream(_request, options) {
      if (mode !== "missing") {
        options?.onTransportAccounting?.([fact]);
        options?.onTransportAccounting?.([{ ...fact, ...(mode === "conflict" ? { status: "failed" as const } : {}) }]);
      }
    } } satisfies ModelRuntime;
    const f = fixture(model);
    const operation = collect(streamModelInvocation({ modelPort: f.port, request, context: context() }));
    if (mode === "duplicate") { await operation; assert.deepEqual(f.counts(), { observed: 1, consumed: 1, records: 1 }); }
    else { await assert.rejects(operation); assert.equal(f.counts().records, 0); assert.equal(f.counts().consumed, 0); }
  }
});

test("stale preparation and absent audit scope reject without send or invented attempt", async () => {
  let generation = 1, sends = 0;
  const model = { ...createModelRuntime(config), getProviderGeneration: () => generation,
    getSupportedUsageModes: () => ["snapshot" as const], async *stream() { sends++; } };
  const f = fixture(model), execution = context();
  const unused = streamModelInvocation({ modelPort: f.port, request, context: execution })[Symbol.asyncIterator]();
  await unused.return?.();
  assert.deepEqual(f.counts(), { observed: 0, consumed: 0, records: 0 });
  const prepared = await f.port.prepare({ request, context: execution });
  generation++;
  await assert.rejects(collect(f.port.stream({ prepared, context: execution })), { code: "prepared_provider_replaced" });
  assert.equal(sends, 0);
  const bad = fixture(model);
  await assert.rejects(collect(streamModelInvocation({ modelPort: bad.port, request,
    context: { ...context(), invocationLogSink: undefined } })), { code: "invocation_scope_required" });
  assert.deepEqual(bad.counts(), { observed: 0, consumed: 0, records: 0 });
});

test("prepare purpose and concurrent preparation cannot grant an extra send", async () => {
  let sends = 0;
  const model = { ...createModelRuntime(config), async *stream() { sends++; } };
  const recorder = new AgentSessionEventRecorder(new InMemoryTranscriptWriter());
  const port = createPublicModelInvokerPort(model, { projectPath: "/project", purpose: "model_prepare",
    settlementPort: { record: recorder.recordModelInvocationSettlement.bind(recorder), query: recorder.queryModelInvocationSettlement.bind(recorder) },
    observeAttempt: attempt => attempt, async consumeAccounting() {},
  });
  const execution = context();
  const outcomes = await Promise.allSettled([port.prepare({ request, context: execution }), port.prepare({ request, context: execution })]);
  assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1);
  const accepted = outcomes.find(result => result.status === "fulfilled");
  assert.ok(accepted && accepted.status === "fulfilled");
  await assert.rejects(collect(port.stream({ prepared: accepted.value, context: execution })), { code: "public_model_prepare_only" });
  const accounting = await finalizeModelInvocation({ modelPort: port, prepared: accepted.value, context: execution });
  assert.deepEqual(accounting.attempts, []); assert.equal(sends, 0);
});

test("stream, cleanup and consumer failures retain originals after actual finalization", async () => {
  const primary = new Error("original stream"), cleanup = new Error("original cleanup"), consumer = new Error("original consumer");
  const fact: ModelAttemptAccounting = { attemptId: "failed-attempt", provider: "p", model: "m", status: "failed", usageSource: "unknown", costSource: "unknown" };
  const model = { ...createModelRuntime(config), stream(_request, options) {
    return { [Symbol.asyncIterator]() { return {
      async next() { throw primary; },
      async return() { options?.onTransportAccounting?.([fact]); throw cleanup; },
    }; } };
  } } satisfies ModelRuntime;
  const f = fixture(model, async () => { throw consumer; });
  const writes: string[] = [], originalWrite = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try {
    await assert.rejects(collect(streamModelInvocation({ modelPort: f.port, request, context: context() })), error => {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.errors[1], consumer);
      const streamError = error.errors[0];
      assert.ok(streamError instanceof AggregateError);
      assert.deepEqual(streamError.errors, [primary, cleanup]);
      assert.equal(streamError.cause, primary); assert.equal(error.cause, streamError);
      return true;
    });
  } finally { process.stderr.write = originalWrite; }
  assert.deepEqual(f.counts(), { observed: 1, consumed: 0, records: 1 });
  const rows = writes.map(line => JSON.parse(line));
  assert.ok(rows.some(row => row.operation === "model:public-drain" && row.level === "warn"));
  assert.ok(rows.some(row => row.operation === "model:invocation-finalize" && row.level === "error"));
  assert.equal(rows.every(row => row.invocationId === "invocation" && row.operationId === "public-operation"), true);
});

test("original native public admission composes with C prepare-only and stream without duplicate consumption", async () => {
  const root = await mkdtemp(join(tmpdir(), "C-public-admission-"));
  let sends = 0, consumed = 0, closed = 0;
  const identities: ReturnType<typeof modelInvocationIdentityFromContext>[] = [];
  const model = createModelRuntime(config, { fetch: async () => {
    sends++;
    return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), { headers: { "content-type": "application/json" } });
  } });
  const operation = createPublicModelOperation({ projectRoot: root, projectKey: "project",
    createStorage({ execution }) {
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: execution.sessionId });
      const dispose = storage.dispose.bind(storage);
      return { ...storage, async dispose() { closed++; await dispose(); } };
    },
    createObservationSink() { return { emit() {}, async deliver() { consumed++; }, async flush() {} }; },
    createModelPort({ admission, settlementPort, consumeAccounting }) {
      const port = createPublicModelInvokerPort(model, { settlementPort, consumeAccounting, projectPath: root,
        purpose: admission.operation, observeAttempt: attempt => attempt });
      const audited = (value: ModelExecutionContext) => ({ ...value, workspaceId: root, invocationLogSink: context().invocationLogSink });
      return { ...port, prepare: input => port.prepare({ ...input, context: audited(input.context) }),
        stream: input => port.stream({ ...input, context: audited(input.context) }) };
    },
  });
  try {
    for (const name of ["model_prepare", "model_stream"] as const) {
      await operation({ projectRoot: root, profileId: "profile", requestId: "same-client-correlation", operation: name,
        principal: { pilotDeckUserId: "user", tenantId: "tenant", actorUserId: "actor" } }, async scope => {
        identities.push(modelInvocationIdentityFromContext(scope.execution));
        if (name === "model_stream") await collect(streamModelInvocation({ modelPort: scope.modelPort, context: scope.execution, request }));
        else {
          const prepared = await scope.modelPort.prepare({ request, context: scope.execution });
          await finalizeModelInvocation({ modelPort: scope.modelPort, prepared, context: scope.execution });
        }
      });
    }
    assert.equal(sends, 1); assert.equal(consumed, 2); assert.equal(closed, 2);
    assert.notEqual(identities[0]!.invocationId, identities[1]!.invocationId);
    for (const [index, identity] of identities.entries()) {
      const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: identity.sessionId });
      try {
        const restored = await cold.restore();
        const metadata = restored.entries.find(entry => entry.type === "session_metadata");
        assert.equal(metadata?.type === "session_metadata" && metadata.metadata.publicModelAdmission?.requestId, "same-client-correlation");
        const accounting = await cold.transcript.queryInvocationAccounting!(identity);
        assert.equal(accounting.state, "settled");
        if (accounting.state === "settled") assert.equal(accounting.accounting.attempts.length, index);
      } finally { await cold.dispose(); }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});
