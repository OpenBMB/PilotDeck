import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";
import { createModelRuntime, type CanonicalModelRequest } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import type { ModelAttemptAccounting } from "../../src/model/protocol/accounting.js";

const complete = { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 };
function record(overrides: Partial<RouterStatsRecord> = {}): RouterStatsRecord {
  return { sessionId: "s", provider: "p", model: "m", role: "main", scenarioType: "explicit", resolvedFrom: "explicit",
    usage: {}, startedAt: "2026-10-19T00:00:00.000Z", endedAt: "2026-10-19T00:00:01.000Z", ...overrides };
}

test("stats distinguish true zero, current unknown, total-only and legacy rows with live/cold parity", () => {
  const directory = mkdtempSync(join(tmpdir(), "C-unknown-stats-"));
  const config = { enabled: true, filePath: join(directory, "stats.json"), modelPricing: { "p/m": { input: 2, output: 4 } } };
  const legacy = record({ usage: { inputTokens: 8 }, cost: { input: 0.3, output: 0, cacheRead: 0, total: 0.3 } });
  writeFileSync(join(directory, "stats.jsonl"), `${JSON.stringify(legacy)}\n`);
  const stats = new TokenStatsCollector(config);
  try {
    assert.deepEqual(stats.snapshot().completeness, { ...complete, legacyUnknownCount: 1 });
    const zero = record({ usage: { inputTokens: 0, outputTokens: 0, nativeCost: 0 }, usageSource: "provider" });
    stats.observe(zero);
    assert.equal(zero.cost?.total, 0);
    const unknown = record({ usageSource: "unknown", costSource: "unknown" });
    stats.observe(unknown);
    assert.equal(unknown.cost, undefined);
    assert.equal(unknown.baselineCost, undefined);
    const totalOnly = record({ usage: { totalTokens: 7 }, usageSource: "provider" });
    stats.observe(totalOnly);
    assert.equal(totalOnly.costSource, "unknown");
    assert.equal(totalOnly.cost, undefined);
    const known = record({ usage: { inputTokens: 1_000_000 }, usageSource: "provider" });
    stats.observe(known);
    assert.equal(known.cost?.total, 2);
    const expected = { unknownUsageCount: 1, unknownCostCount: 2, legacyUnknownCount: 1 };
    assert.deepEqual(stats.snapshot().completeness, expected);
    assert.equal(stats.snapshot().totalCost, 2.3);
    assert.deepEqual(stats.snapshot().costSources, { legacy_unknown: 1, provider_reported: 1, unknown: 2, configured_price: 1 });
    assert.deepEqual(stats.modelUsageSnapshot()[0]?.completeness, expected);
    assert.deepEqual(stats.modelUsageSnapshot()[0]?.roles.main?.completeness, expected);
    const cold = new TokenStatsCollector(config);
    try {
      assert.deepEqual(cold.snapshot(), stats.snapshot());
      assert.deepEqual(cold.sessionSnapshot("s"), stats.sessionSnapshot("s"));
      assert.deepEqual(cold.hourlySnapshots(), stats.hourlySnapshots());
      assert.deepEqual(cold.modelUsageSnapshot(), stats.modelUsageSnapshot());
      assert.deepEqual(JSON.parse(readFileSync(join(directory, "stats.jsonl"), "utf8").split("\n")[0]!), legacy);
    } finally { cold.dispose(); }
    const copy = stats.snapshot();
    copy.completeness!.unknownCostCount = 99;
    copy.perModelUsage["p/m"]!.roles.main!.completeness!.unknownCostCount = 99;
    assert.deepEqual(stats.snapshot().completeness, expected);
    assert.deepEqual(stats.modelUsageSnapshot()[0]?.roles.main?.completeness, expected);
  } finally { stats.dispose(); rmSync(directory, { recursive: true, force: true }); }
});

test("old rows missing either provenance field stay legacy without repricing", () => {
  const directory = mkdtempSync(join(tmpdir(), "C-legacy-stats-"));
  const rows = [record(), record({ usage: { inputTokens: 2 }, costSource: "configured_price",
    cost: { input: 0.5, output: 0, cacheRead: 0, total: 0.5 } }), record({ usageSource: "provider", usage: { inputTokens: 0 } })];
  const raw = rows.map(row => JSON.stringify(row)).join("\n") + "\n";
  writeFileSync(join(directory, "stats.jsonl"), raw);
  const stats = new TokenStatsCollector({ enabled: true, filePath: join(directory, "stats.json") });
  try {
    assert.deepEqual(stats.snapshot().completeness, { ...complete, legacyUnknownCount: 3 });
    assert.equal(stats.snapshot().totalCost, 0.5);
    assert.equal(readFileSync(join(directory, "stats.jsonl"), "utf8"), raw);
  } finally { stats.dispose(); rmSync(directory, { recursive: true, force: true }); }
});

test("duplicate mixed callbacks produce one original stats row per send and matching cold settlement counts", async () => {
  const directory = mkdtempSync(join(tmpdir(), "C-router-unknown-"));
  const statsConfig = { enabled: true, filePath: join(directory, "stats.json") };
  const stats = new TokenStatsCollector(statsConfig);
  const cfg = parseModelConfig({ providers: { p: { protocol: "openai", url: "https://example.test/v1", apiKey: "test", models: { m: {} } } } });
  const model = createModelRuntime(cfg);
  const facts: ModelAttemptAccounting[] = [
    { attemptId: "unknown", provider: "p", model: "m", status: "failed", usageSource: "unknown", costSource: "unknown" },
    { attemptId: "zero", provider: "p", model: "m", status: "completed", usageSource: "provider", usage: { inputTokens: 0, nativeCost: 0 }, costUsd: 0, costSource: "provider_reported" },
  ];
  model.stream = async function* (_request, options) {
    yield { type: "message_end", finishReason: "stop" };
    options?.onTransportAccounting?.([...facts, structuredClone(facts[0]!)]);
    options?.onTransportAccounting?.([...facts, structuredClone(facts[0]!)]);
  };
  const router = createRouterRuntime({ enabled: false, stats: statsConfig }, { modelRuntime: model, usageObserver: {
    stats, getSessionUsage: () => undefined, observeSessionUsage() {}, observeRequest: row => stats.observe(row), async dispose() { stats.dispose(); },
  } });
  try {
    const port = createRouterModelInvokerPort(router);
    const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "call" };
    const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [] };
    const prepared = await port.prepare({ request, context });
    for await (const _ of port.stream({ prepared, context })) {}
    const bill = (await port.settleInvocation!({ prepared, context }))!;
    assert.equal(bill.coverage, "attempts");
    assert.equal(bill.attempts.length, 2);
    assert.equal(bill.knownCostUsd, 0);
    assert.deepEqual(bill.completeness, { unknownUsageCount: 1, unknownCostCount: 1, legacyUnknownCount: 0 });
    assert.equal(stats.snapshot().totalRequests, 2);
    assert.deepEqual(stats.snapshot().completeness, bill.completeness);
    const cold = new TokenStatsCollector(statsConfig);
    try { assert.deepEqual(cold.snapshot(), stats.snapshot()); } finally { cold.dispose(); }
  } finally { await router.shutdown(); rmSync(directory, { recursive: true, force: true }); }
});
