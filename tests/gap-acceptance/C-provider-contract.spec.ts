import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertProviderChain, requireLiveAuthorization, type LiveAuthorization, type ProviderChainEvidence } from "./C-provider-contract.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";
import { createModelStatsEntitySource } from "../../src/router/stats/ModelStatsEntitySource.js";

const authorized: LiveAuthorization = { provider: "fixture", model: "fixed", serviceIdentity: "local fixture",
  serviceVersion: "1", quotaEvidence: "test-only authorization", quotaObservedAt: "2026-10-21T00:00:00Z",
  remainingRequests: 4, maxRequests: 4, maxInputTokens: 2048, maxOutputTokens: 1024,
  maxOutputTokensPerRequest: 256, retries: 0 };

test("fixture defaults to no live admission; missing or inconsistent authorization fails before transport", () => {
  assert.equal(requireLiveAuthorization(), undefined);
  assert.equal(requireLiveAuthorization("fixture", authorized), undefined);
  assert.throws(() => requireLiveAuthorization("live"), /explicit current quota/);
  for (const change of [{ quotaEvidence: "" }, { remainingRequests: 0 }, { maxRequests: 5 },
    { maxInputTokens: NaN }, { maxOutputTokensPerRequest: 2048 }, { retries: 1 }, { quotaObservedAt: "unknown" }]) {
    assert.throws(() => requireLiveAuthorization("live", { ...authorized, ...change } as LiveAuthorization));
  }
  const admitted = requireLiveAuthorization("live", authorized)!;
  assert.deepEqual(admitted, authorized);
  assert.ok(Object.isFrozen(admitted));
});

function fixture(): ProviderChainEvidence {
  const rows: RouterStatsRecord[] = ["completed", "cancelled"].map((status, index) => ({
    invocationId: `call-${index}`, attemptId: `attempt-${index}`, provider: "fixture", model: "fixed",
    sessionId: "session", projectPath: "/isolated", scenarioType: "explicit", resolvedFrom: "explicit",
    status: status as "completed" | "cancelled", usage: { inputTokens: 7, outputTokens: index + 1 },
    usageSource: "provider", costSource: "built_in_estimate",
    cost: { input: .01, output: .01, cacheRead: 0, total: .02 },
    startedAt: "2026-10-21T00:00:00Z", endedAt: "2026-10-21T00:00:01Z",
  }));
  return { sends: rows.map(row => ({ invocationId: row.invocationId!, attemptId: row.attemptId!, provider: row.provider,
    model: row.model, status: row.status!, responseComplete: row.status === "completed", usage: row.usage,
    usageSource: row.usageSource! })), trace: rows.map(row => ({ invocationId: row.invocationId!, attemptId: row.attemptId! })),
    stats: rows, durable: structuredClone(rows), sdk: structuredClone(rows) };
}
const expected = { provider: "fixture", model: "fixed", projectPath: "/isolated", sessionId: "session", sends: 2 };

test("same-run assertion preserves partial cancellation usage and estimated cost provenance", () => {
  assertProviderChain(fixture(), expected);
});

test("same-run assertion rejects duplicated, missing, foreign, rewritten and falsely complete evidence", () => {
  const mutations: ((value: any) => void)[] = [
    value => value.stats.push(structuredClone(value.stats[0])),
    value => value.trace.pop(),
    value => value.sdk[0].attemptId = "foreign",
    value => value.durable[1].usage.outputTokens = 999,
    value => value.sends[1].responseComplete = true,
    value => value.sdk[0].costSource = "provider_reported",
    value => value.sdk[0].sessionId = "other",
    value => value.stats[0].costSource = undefined,
  ];
  for (const mutate of mutations) { const value = structuredClone(fixture()); mutate(value); assert.throws(() => assertProviderChain(value, expected)); }
});

test("original collector cold journal and entity query preserve provider partial usage and unknown cost", async () => {
  const directory = mkdtempSync(join(tmpdir(), "C-provider-accounting-"));
  const config = { enabled: true, filePath: join(directory, "stats.json") };
  const collector = new TokenStatsCollector(config);
  let cold: TokenStatsCollector | undefined;
  try {
    const rows = structuredClone(fixture().stats);
    rows[0]!.usage.nativeCost = 0;
    rows[0]!.costSource = "provider_reported";
    rows[0]!.cost = { input: 0, output: 0, cacheRead: 0, total: 0 };
    rows[1]!.costSource = "unknown";
    delete rows[1]!.cost;
    for (const row of rows) collector.observe(row);
    const live = collector.readEntityJournal().lines.filter(Boolean).map(line => JSON.parse(line));
    assert.deepEqual(live, rows);
    collector.dispose();
    cold = new TokenStatsCollector(config);
    assert.deepEqual(cold.readEntityJournal().lines.filter(Boolean).map(line => JSON.parse(line)), live);
    const scope = { projectId: "accounting-project", sessionId: "session" };
    const source = createModelStatsEntitySource({ scope, projectRoot: "/isolated", collector: cold });
    const page = await source.read({ scope, limit: 10 });
    assert.equal(page.durability, "durable");
    assert.equal(page.completeness, "incomplete");
    assert.ok(page.reasons.includes("model_stats_trace_mapping_unavailable"));
    assert.deepEqual(page.records.map(row => row.data.accounting), live);
    const snapshot = cold.sessionSnapshot("session")!;
    assert.equal(snapshot.aggregate.totalRequests, 2);
    assert.equal(snapshot.aggregate.totalInputTokens, 14);
    assert.equal(snapshot.aggregate.totalOutputTokens, 3);
    assert.equal(snapshot.aggregate.costSources.provider_reported, 1);
    assert.equal(snapshot.aggregate.costSources.unknown, 1);
    assert.equal(snapshot.aggregate.completeness?.unknownCostCount, 1);
    assert.deepEqual(await source.read({ scope, limit: 10 }), page);
    assert.equal(cold.sessionSnapshot("session")!.aggregate.totalRequests, 2);
  } finally { collector.dispose(); cold?.dispose(); rmSync(directory, { recursive: true, force: true }); }
});
