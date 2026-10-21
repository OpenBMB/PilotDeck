import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createModelStatsEntitySource } from "../../src/router/stats/ModelStatsEntitySource.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";
import { isEntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import { isRuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { createNativeRouterUsageObserver, type RouterStatsPort } from "../../src/router/usage/RouterUsageObserver.js";

const scope = { projectId: "project-a", sessionId: "shared-session", actorId: "authorized-reader" };
const projectRoot = "/projects/a";
function record(index: number, changes: Partial<RouterStatsRecord> = {}): RouterStatsRecord {
  return { sessionId: scope.sessionId, projectPath: projectRoot, invocationId: `call-${index}`, attemptId: `attempt-${index}`,
    provider: "p", model: "m", scenarioType: "explicit", resolvedFrom: "explicit", status: "completed",
    usage: {}, usageSource: "unknown", costSource: "unknown",
    startedAt: "2026-10-19T00:00:00.000Z", endedAt: "2026-10-19T00:00:01.000Z", ...changes };
}
function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "C-entity-stats-"));
  const config = { enabled: true, filePath: join(directory, "stats.json") };
  const collector = new TokenStatsCollector(config);
  const source = createModelStatsEntitySource({ scope, projectRoot, collector });
  return { directory, config, collector, source, close() { collector.dispose(); rmSync(directory, { recursive: true, force: true }); } };
}

test("original journal pages isolate projects, stay stable across appends, and report a restart cursor gap", async () => {
  const f = fixture();
  try {
    f.collector.observe(record(1));
    f.collector.observe(record(9, { projectPath: "/projects/b" }));
    f.collector.observe(record(2));
    f.collector.observe(record(3));
    const before = readFileSync(join(f.directory, "stats.jsonl"), "utf8");
    const first = await f.source.read({ scope, limit: 1 });
    const observer = createNativeRouterUsageObserver({ stats: f.collector });
    const port: RouterStatsPort = observer.stats;
    assert.deepEqual(await createModelStatsEntitySource({ scope, projectRoot, collector: port }).read({ scope, limit: 1 }), first);
    assert.equal(first.completeness, "incomplete"); assert.equal(first.durability, "durable");
    assert.ok(first.reasons.includes("model_stats_not_invocation_history"));
    assert.equal(first.records[0]?.data.entityId, "attempt-1"); assert.ok(first.nextCursor);
    const cursorText = Buffer.from(first.nextCursor, "base64url").toString("utf8");
    assert.ok(!cursorText.includes("accounting")); assert.ok(!cursorText.includes(projectRoot));
    f.collector.observe(record(4));
    const request = { scope, limit: 1, cursor: first.nextCursor };
    const second = await f.source.read(request);
    assert.deepEqual(await f.source.read(request), second);
    assert.equal(second.records[0]?.data.entityId, "attempt-2");
    const third = await f.source.read({ scope, limit: 1, cursor: second.nextCursor });
    assert.equal(third.records[0]?.data.entityId, "attempt-3"); assert.equal(third.nextCursor, undefined);
    const cold = new TokenStatsCollector(f.config);
    try {
      const source = createModelStatsEntitySource({ scope, projectRoot, collector: cold });
      const restarted = await source.read(request);
      assert.deepEqual(restarted.reasons, ["model_stats_cursor_expired"]); assert.deepEqual(restarted.records, []);
      const all = await source.read({ scope, limit: 100 });
      assert.deepEqual(all.records.map(row => row.data.entityId), ["attempt-1", "attempt-2", "attempt-3", "attempt-4"]);
      for (const row of all.records) {
        assert.ok(isRuntimeRecord(row)); assert.ok(isEntityChange(row.data.entityChange));
        assert.equal(row.correlation.actorId, scope.actorId);
        assert.equal(row.correlation.operationId, undefined);
        assert.equal(row.correlation.modelInvocationId, undefined);
        assert.equal(row.data.correlationMapping, "projection_identity_only");
        const accounting = row.data.accounting as RouterStatsRecord;
        assert.equal(accounting.costSource, "unknown"); assert.equal(accounting.cost, undefined);
      }
    } finally { cold.dispose(); }
    assert.ok(readFileSync(join(f.directory, "stats.jsonl"), "utf8").startsWith(before));
    assert.deepEqual((await f.source.read({ scope, limit: 1, entityId: "attempt-2" })).records.map(row => row.data.entityId), ["attempt-2"]);
    const operation = await f.source.read({ scope, limit: 1, operationId: "call-1" });
    assert.deepEqual(operation.records, []); assert.ok(operation.reasons.includes("model_stats_operation_mapping_unavailable"));
    await assert.rejects(f.source.read({ scope: { ...scope, projectId: "project-b" }, limit: 1 }), /scope mismatch/);
    await assert.rejects(f.source.read({ scope: { ...scope, actorId: "foreign-actor" }, limit: 1 }), /scope mismatch/);
    await assert.rejects(f.source.read({ scope, limit: 2, cursor: first.nextCursor }), /Invalid model stats source cursor/);
    await assert.rejects(f.source.read({ scope, limit: 1, cursor: "invalid" }));
  } finally { f.close(); }
});

test("source reads beyond bounded recent and requestLog windows without creating history storage", async () => {
  const f = fixture();
  try {
    for (let index = 0; index < 505; index += 1) f.collector.observe(record(index));
    assert.ok(f.collector.recent(1000).length < 505);
    assert.ok(f.collector.sessionSnapshot(scope.sessionId)!.requestLog.length < 505);
    const before = readFileSync(join(f.directory, "stats.jsonl"), "utf8");
    const page = await f.source.read({ scope, limit: 1000 });
    assert.equal(page.records.length, 505); assert.equal(page.completeness, "incomplete");
    assert.equal(readFileSync(join(f.directory, "stats.jsonl"), "utf8"), before);
  } finally { f.close(); }
});

test("disabled, absent and lost journals remain explicit unavailable sources", async () => {
  const absent = createModelStatsEntitySource({ scope, projectRoot });
  assert.deepEqual((await absent.read({ scope, limit: 1 })).reasons, ["model_stats_source_unavailable"]);
  const replaced = createModelStatsEntitySource({ scope, projectRoot, collector: {} });
  assert.deepEqual((await replaced.read({ scope, limit: 1 })).reasons, ["model_stats_source_unavailable"]);
  const disabled = createModelStatsEntitySource({ scope, projectRoot, collector: new TokenStatsCollector({ enabled: false }) });
  assert.deepEqual((await disabled.read({ scope, limit: 1 })).reasons, ["model_stats_disabled"]);
  const f = fixture();
  try {
    f.collector.observe(record(1)); unlinkSync(join(f.directory, "stats.jsonl"));
    const lost = await f.source.read({ scope, limit: 1 });
    assert.equal(lost.completeness, "unavailable"); assert.deepEqual(lost.reasons, ["model_stats_journal_unavailable"]);
  } finally { f.close(); }
});

test("legacy identities, unbound projects and malformed journal rows report mapping gaps", async () => {
  const f = fixture();
  try {
    f.collector.observe(record(1, { projectPath: undefined }));
    f.collector.observe(record(2, { invocationId: undefined }));
    f.collector.observe(record(3, { status: "failed", usage: { inputTokens: 2 }, usageSource: "provider",
      cost: { input: 0.5, output: 0, cacheRead: 0, total: 0.5 }, costSource: "configured_price" }));
    appendFileSync(join(f.directory, "stats.jsonl"), "{broken\nnull\n");
    const page = await f.source.read({ scope, limit: 10 });
    assert.deepEqual(page.records.map(row => row.data.entityId), ["attempt-3"]);
    assert.ok(page.reasons.includes("model_stats_project_mapping_unavailable"));
    assert.ok(page.reasons.includes("model_stats_identity_or_content_gap"));
    assert.ok(page.reasons.includes("model_stats_invalid_row"));
    assert.equal((page.records[0]?.data.accounting as RouterStatsRecord).status, "failed");
    assert.equal((page.records[0]?.data.accounting as RouterStatsRecord).costSource, "configured_price");
    assert.equal((page.records[0]?.data.accounting as RouterStatsRecord).cost?.total, 0.5);
    assert.equal((page.records[0]?.data.entityChange as { action: string }).action, "stats.recorded");
  } finally { f.close(); }
});

test("clear and retention compaction expire original journal cursors", async () => {
  for (const change of ["clear", "compact"] as const) {
    const f = fixture();
    try {
      f.collector.observe(record(1)); f.collector.observe(record(2));
      const first = await f.source.read({ scope, limit: 1 }); assert.ok(first.nextCursor);
      if (change === "clear") f.collector.clear();
      else {
        const compacted = new TokenStatsCollector({ ...f.config, retentionMs: 60_000 });
        try {
          const source = createModelStatsEntitySource({ scope, projectRoot, collector: compacted });
          assert.ok((await source.read({ scope, limit: 1 })).reasons.includes("model_stats_retention_window"));
        } finally { compacted.dispose(); }
      }
      const expired = await f.source.read({ scope, limit: 1, cursor: first.nextCursor });
      assert.equal(expired.completeness, "incomplete"); assert.deepEqual(expired.records, []);
      assert.deepEqual(expired.reasons, ["model_stats_cursor_expired"]);
    } finally { f.close(); }
  }
});
