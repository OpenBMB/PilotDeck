import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RuntimeEntityStore, isEntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import { isRuntimeRecord, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";
import { createNativeRouterUsageObserver, type RouterUsageObserver } from "../../src/router/usage/RouterUsageObserver.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createModelRuntime } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";

const scope = { projectId: "/project/a", workspaceId: "workspace-a", actorId: "host-actor" };
function row(changes: Partial<RouterStatsRecord> = {}): RouterStatsRecord {
  return { sessionId: "session", projectPath: "/project/a", invocationId: "call", attemptId: "attempt",
    provider: "p", model: "m", scenarioType: "explicit", resolvedFrom: "explicit", status: "failed",
    usage: {}, usageSource: "unknown", costSource: "unknown",
    startedAt: "2026-10-20T00:00:00.000Z", endedAt: "2026-10-20T00:00:01.000Z", ...changes };
}

test("native original stats point writes once and publishes one scoped memory projection to the supplied store", async () => {
  const directory = mkdtempSync(join(tmpdir(), "C-entity-producer-"));
  try {
    const stats = new TokenStatsCollector({ enabled: true, filePath: join(directory, "stats.json") });
    const records: RuntimeRecord[] = [];
    const store = new RuntimeEntityStore(100, { emit(record) { records.push(record); } });
    const observer = createNativeRouterUsageObserver({ stats, entityObservationSink: store, entityObservationScope: scope });
    observer.observeRequest(row());
    assert.equal(stats.snapshot().totalRequests, 1);
    const history = store.query({ projectId: scope.projectId, sessionId: "session", entityType: "model.attempt" });
    assert.equal(history.records.length, 1);
    const fact = history.records[0]!;
    assert.ok(isRuntimeRecord(fact)); assert.ok(isEntityChange(fact.data.entityChange));
    assert.equal(fact.correlation.actorId, scope.actorId); assert.equal(fact.correlation.workspaceId, scope.workspaceId);
    assert.equal(fact.correlation.logicalCallId, "call"); assert.equal(fact.data.entityId, "attempt");
    assert.equal(fact.correlation.operationId, undefined);
    assert.equal(fact.data.durability, "memory"); assert.equal(fact.data.completeness, "incomplete");
    assert.equal((fact.data.accounting as RouterStatsRecord).status, "failed");
    assert.equal((fact.data.accounting as RouterStatsRecord).costSource, "unknown");
    assert.equal(records.filter(record => record.name === "model.stats.recorded").length, 1);
    await observer.dispose();
    const ended = records.filter(record => record.name === "producer.ended");
    assert.equal(ended.length, 1);
    assert.equal(ended[0]!.producerId, fact.producerId);
    assert.equal(new TokenStatsCollector({ enabled: true, filePath: join(directory, "stats.json") }).snapshot().totalRequests, 1);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("missing identities produce an explicit source gap and never a fabricated attempt", async () => {
  const store = new RuntimeEntityStore();
  const observer = createNativeRouterUsageObserver({ statsConfig: { enabled: false },
    entityObservationSink: store, entityObservationScope: scope });
  observer.observeRequest(row({ invocationId: undefined, attemptId: undefined }));
  assert.equal(store.query({ projectId: scope.projectId, sessionId: "session", entityType: "model.attempt" }).records.length, 0);
  const gap = store.query({ projectId: scope.projectId, sessionId: "session", entityType: "model.stats.source" }).records[0]!;
  assert.deepEqual(gap.data.missing, ["invocation", "attempt"]);
  assert.ok((gap.data.reasons as string[]).includes("model_stats_identity_gap"));
  assert.equal((gap.data.entityChange as { phase: string }).phase, "result_unknown");
  await observer.dispose();
});

test("same session and attempt IDs in two trusted projects remain isolated; absent scope stays a gap", async () => {
  const store = new RuntimeEntityStore();
  const observers = [scope, { ...scope, projectId: "/project/b", workspaceId: "workspace-b" }, {}].map(trusted =>
    createNativeRouterUsageObserver({ statsConfig: { enabled: false }, entityObservationSink: store, entityObservationScope: trusted }));
  for (const observer of observers) observer.observeRequest(row());
  for (const projectId of ["/project/a", "/project/b"]) {
    const records = store.query({ projectId, sessionId: "session", entityType: "model.attempt" }).records;
    assert.equal(records.length, 1); assert.equal(records[0]!.correlation.projectId, projectId);
  }
  const missing = store.query({ sessionId: "session", entityType: "model.stats.source" });
  // The no-scope source never becomes a model.attempt in a known project.
  assert.equal(missing.records.filter(record => record.correlation.projectId).length, 0);
  for (const observer of observers) await observer.dispose();
});

test("sink emit and flush failures do not replay statistics or change observation results", async () => {
  const stats = new TokenStatsCollector({ enabled: false });
  let observed = 0, flushed = 0;
  stats.observe = () => { observed++; };
  const observer = createNativeRouterUsageObserver({ stats, entityObservationScope: scope,
    entityObservationSink: { emit() { throw new Error("sink failure"); }, async flush() { flushed++; throw new Error("flush failure"); } } });
  assert.doesNotThrow(() => observer.observeRequest(row()));
  await observer.dispose();
  assert.equal(observed, 1); assert.ok(flushed > 0);
});

test("original stats failure is rethrown by identity without a successful entity observation", async () => {
  const stats = new TokenStatsCollector({ enabled: false });
  const failure = new Error("stats failure"), records: RuntimeRecord[] = [];
  stats.observe = () => { throw failure; };
  const observer = createNativeRouterUsageObserver({ stats, entityObservationScope: scope,
    entityObservationSink: { emit(record) { records.push(record); } } });
  assert.throws(() => observer.observeRequest(row()), error => error === failure);
  assert.equal(records.some(record => record.name === "model.stats.recorded"), false);
  await observer.dispose();
});

test("dispose waits for the original sink flush and releases its producer once even on stats flush failure", async () => {
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  const records: RuntimeRecord[] = [];
  const stats = new TokenStatsCollector({ enabled: false });
  const failure = new Error("stats flush failed");
  stats.flush = async () => { throw failure; };
  const observer = createNativeRouterUsageObserver({ stats, entityObservationScope: scope,
    entityObservationSink: { emit(record) { records.push(record); }, flush: () => pending } });
  let done = false;
  const disposal = observer.dispose().then(() => assert.fail("original failure expected"), error => {
    assert.equal(error, failure); done = true;
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false); assert.equal(records.filter(record => record.name === "producer.ended").length, 1);
  finish(); await disposal;
  await assert.rejects(observer.dispose(), error => error === failure);
  assert.equal(records.filter(record => record.name === "producer.ended").length, 1);
});

test("RouterRuntime forwards optional capabilities only to its native observer, preserving caller observer ownership", async () => {
  const model = createModelRuntime(parseModelConfig({ providers: { p: { protocol: "openai", url: "https://example.invalid/v1",
    apiKey: "fixture", models: { m: {} } } } }));
  for (const supplied of [false, true]) {
    const records: RuntimeRecord[] = [];
    let externalObservations = 0, disposed = 0;
    const external: RouterUsageObserver = { stats: new TokenStatsCollector({ enabled: false }), getSessionUsage: () => undefined,
      observeSessionUsage() {}, observeRequest() { externalObservations++; }, async dispose() { disposed++; } };
    const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, { modelRuntime: model,
      ...(supplied ? { usageObserver: external } : {}), entityObservationScope: scope,
      entityObservationSink: { emit(record) { records.push(record); } } });
    router.observeModelAttempt({ attemptId: "attempt", provider: "p", model: "m", status: "completed",
      usageSource: "unknown", costSource: "unknown" }, { sessionId: "session", turnId: "turn", runId: "run",
      operationId: "operation", invocationId: "call" }, { projectPath: scope.projectId, caller: "public_model", purpose: "model_stream" });
    assert.equal(records.filter(record => record.name === "model.stats.recorded").length, supplied ? 0 : 1);
    assert.equal(externalObservations, supplied ? 1 : 0);
    await router.shutdown(); assert.equal(disposed, supplied ? 1 : 0);
  }
});
