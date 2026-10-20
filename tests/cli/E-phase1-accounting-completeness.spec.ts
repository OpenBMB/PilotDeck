import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import type { GatewayModelUsage, GatewayUsageSnapshotResult } from "../../src/gateway/protocol/types.js";
import { createQueryWithTransport } from "../../packages/sdk/src/client.js";
import type { GatewayTransportClient } from "../../packages/sdk/src/transport.js";
import type { PilotDeckInvocationAccounting, PilotDeckModelUsageSnapshot } from "../../packages/sdk/src/types.js";
import type { ModelInvocationAccounting } from "../../src/model/protocol/accounting.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";

type Aggregate = NonNullable<GatewayUsageSnapshotResult["aggregate"]>;
type Request = NonNullable<GatewayUsageSnapshotResult["requests"]>[number];

function aggregate(cost: number, count: number, completeness?: Aggregate["completeness"]): Aggregate {
  return {
    totalRequests: count, totalInputTokens: 0, totalOutputTokens: 0,
    totalCost: cost, totalBaselineCost: cost, totalSavedCost: 0,
    perScenario: {}, perModel: { "test/model": cost }, perProvider: { test: cost },
    perTier: {}, perRole: { main: count }, costSources: {},
    ...(completeness ? { completeness } : {}),
  };
}

function request(fields: Partial<Request>): Request {
  return { provider: "test", model: "model", role: "main", usage: {},
    startedAt: "2026-10-19T00:00:00Z", endedAt: "2026-10-19T00:00:01Z", ...fields };
}

function fixture(totals: Aggregate, requests: Request[], models: GatewayModelUsage[] = []) {
  const calls: Array<[string, string | undefined]> = [];
  const registry = Object.create(ProjectRuntimeRegistry.prototype) as ProjectRuntimeRegistry;
  registry.resolve = (projectKey) => {
    calls.push(["resolve", projectKey]);
    return { router: { stats: {
      snapshot: () => totals,
      sessionSnapshot: (sessionId: string) => {
        calls.push(["session", sessionId]);
        return { sessionId, aggregate: totals, requestLog: requests };
      },
      modelUsageSnapshot: (sessionId?: string) => { calls.push(["models", sessionId]); return models; },
    } } } as ReturnType<ProjectRuntimeRegistry["resolve"]>;
  };
  return { registry, calls };
}

function sdkTransport(registry: ProjectRuntimeRegistry): GatewayTransportClient {
  return {
    async connect() { return { mode: "remote", capabilities: ["usage_snapshot", "model_usage_snapshot"] }; },
    async request(method, params) {
      if (method === "new_session") return { sessionKey: "session" };
      if (method === "usage_snapshot") return JSON.parse(JSON.stringify(registry.usageSnapshotForSdk(params ?? {})));
      if (method === "model_usage_snapshot") return JSON.parse(JSON.stringify(registry.modelUsageSnapshotForSdk(params ?? {})));
      throw new Error(`Unexpected request: ${method}`);
    },
    stream(method) {
      assert.equal(method, "submit_turn");
      return { async *[Symbol.asyncIterator]() {} };
    },
    close() {},
  };
}

const zero = request({ usage: { inputTokens: 0, outputTokens: 0 }, usageSource: "provider",
  cost: { input: 0, output: 0, cacheRead: 0, total: 0 }, costSource: "provider_reported" });
const unknown = request({ usageSource: "unknown", costSource: "unknown" });
const paid = request({ usage: { inputTokens: 10, outputTokens: 2 }, usageSource: "provider",
  cost: { input: 0.5, output: 0.25, cacheRead: 0, total: 0.75 }, costSource: "configured_price" });

for (const scenario of [
  { name: "real zero", cost: 0, records: [zero], completeness: { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 } },
  { name: "current unknown", cost: 0, records: [unknown], completeness: { unknownUsageCount: 1, unknownCostCount: 1, legacyUnknownCount: 0 } },
  { name: "mixed known subtotal", cost: 0.75, records: [paid, unknown], completeness: { unknownUsageCount: 1, unknownCostCount: 1, legacyUnknownCount: 0 } },
  { name: "legacy missing fields", cost: 0, records: [request({})], completeness: undefined },
  { name: "legacy uncertainty count", cost: 0.75, records: [request({ cost: paid.cost, costSource: "legacy_unknown" })],
    completeness: { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 1 } },
]) {
  test(`E accounting preserves ${scenario.name} through Gateway and SDK usage`, async () => {
    const source = aggregate(scenario.cost, scenario.records.length, scenario.completeness);
    const records = structuredClone(scenario.records);
    const before = structuredClone({ source, records });
    const { registry, calls } = fixture(source, records);
    const mapped = registry.usageSnapshotForSdk({ projectKey: "project", sessionKey: "session" });
    assert.deepEqual(mapped, { scope: "session", sessionId: "session", availability: "available", aggregate: source, requests: records });
    assert.ok(mapped.aggregate);
    assert.deepEqual(calls, [["resolve", "project"], ["session", "session"]]);
    assert.notEqual(mapped.aggregate, source);
    assert.notEqual(mapped.requests![0]!.usage, records[0]!.usage);
    assert.equal(Object.hasOwn(mapped.aggregate, "completeness"), scenario.completeness !== undefined);
    for (let index = 0; index < records.length; index++) {
      assert.equal(Object.hasOwn(mapped.requests![index]!, "cost"), Object.hasOwn(records[index]!, "cost"));
      assert.equal(Object.hasOwn(mapped.requests![index]!, "usageSource"), Object.hasOwn(records[index]!, "usageSource"));
    }
    const run = createQueryWithTransport("unused", { projectKey: "project" }, sdkTransport(registry));
    try {
      const usage = await run.usage();
      assert.equal(usage.totalCostUsd, scenario.cost);
      assert.equal(usage.totalCost, scenario.cost);
      assert.deepEqual(usage.completeness, scenario.completeness);
      assert.equal(Object.hasOwn(usage, "completeness"), scenario.completeness !== undefined);
    } finally { run.close(); }
    if (mapped.aggregate.completeness) mapped.aggregate.completeness.unknownCostCount = 99;
    mapped.aggregate.perModel["test/model"] = 99;
    mapped.requests![0]!.usage.inputTokens = 99;
    if (mapped.requests![0]!.cost) mapped.requests![0]!.cost!.total = 99;
    assert.deepEqual({ source, records }, before);
  });
}

test("E accounting preserves model and role completeness without aliasing Router state", async () => {
  const role = { totalRequests: 1, inputTokens: 10, outputTokens: 2, cacheReadTokens: 0,
    cacheWriteTokens: 0, totalTokens: 12, totalCost: 0.75,
    costSources: { configured_price: 1 },
    completeness: { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 } };
  const models: GatewayModelUsage[] = [{
    ...role, provider: "test", model: "model", totalRequests: 2,
    costSources: { configured_price: 1, unknown: 1 },
    completeness: { unknownUsageCount: 1, unknownCostCount: 1, legacyUnknownCount: 0 },
    roles: { main: role, subagent: { ...role, totalCost: 0, costSources: { legacy_unknown: 1 }, completeness: undefined } },
  }];
  delete models[0]!.roles.subagent!.completeness;
  const before = structuredClone(models);
  const { registry } = fixture(aggregate(0.75, 2), [], models);
  const mapped = registry.modelUsageSnapshotForSdk({ projectKey: "project", sessionKey: "session" });
  const sdkShape: PilotDeckModelUsageSnapshot = mapped;
  assert.deepEqual(sdkShape, { scope: "session", sessionId: "session", availability: "available", models });
  const run = createQueryWithTransport("unused", { projectKey: "project" }, sdkTransport(registry));
  try { assert.deepEqual(await run.modelUsage(), sdkShape); } finally { run.close(); }
  assert.equal(Object.hasOwn(mapped.models[0]!.roles.subagent!, "completeness"), false);
  mapped.models[0]!.completeness!.unknownUsageCount = 99;
  mapped.models[0]!.roles.main!.completeness!.unknownCostCount = 99;
  mapped.models[0]!.costSources.unknown = 99;
  mapped.models[0]!.roles.main!.costSources.configured_price = 99;
  assert.deepEqual(models, before);
});

test("E accounting project snapshots and old invocation shapes do not certify completeness", () => {
  const { registry, calls } = fixture(aggregate(0, 0), []);
  const mapped = registry.usageSnapshotForSdk({ projectKey: "project" });
  assert.ok(mapped.aggregate);
  assert.equal(mapped.scope, "project");
  assert.equal(Object.hasOwn(mapped, "requests"), false);
  assert.equal(Object.hasOwn(mapped.aggregate, "completeness"), false);
  assert.deepEqual(calls, [["resolve", "project"]]);
  const oldAccounting: ModelInvocationAccounting = { invocationId: "old", coverage: "single_attempt_estimate", attempts: [], knownCostUsd: 0 };
  const sdkAccounting: PilotDeckInvocationAccounting = oldAccounting;
  assert.equal(Object.hasOwn(sdkAccounting, "completeness"), false);
});

test("E maps real live and cold collector completeness through Gateway and SDK JSON without repricing legacy rows", async () => {
  const directory = mkdtempSync(join(tmpdir(), "E-accounting-collector-"));
  const filePath = join(directory, "stats.json");
  const journal = join(directory, "stats.jsonl");
  const row = (fields: Partial<RouterStatsRecord>): RouterStatsRecord => ({
    sessionId: "session", provider: "test", model: "model", role: "main",
    scenarioType: "explicit", resolvedFrom: "explicit", usage: {},
    startedAt: "2026-10-19T00:00:00.000Z", endedAt: "2026-10-19T00:00:01.000Z", ...fields,
  });
  const legacy = row({ usage: { inputTokens: 2 }, cost: { input: 0.25, output: 0, cacheRead: 0, total: 0.25 } });
  const legacyLine = JSON.stringify(legacy);
  writeFileSync(journal, `${legacyLine}\n`);
  const live = new TokenStatsCollector({ enabled: true, filePath });
  let cold: TokenStatsCollector | undefined;
  try {
    live.observe(row({ usage: { inputTokens: 0, outputTokens: 0, nativeCost: 0 }, usageSource: "provider" }));
    live.observe(row({ role: "subagent", usageSource: "unknown", costSource: "unknown" }));
    live.observe(row({ role: "subagent", usage: { inputTokens: 10, outputTokens: 2, nativeCost: 0.75 }, usageSource: "provider" }));
    const raw = readFileSync(journal, "utf8");
    cold = new TokenStatsCollector({ enabled: true, filePath });
    const expected = { unknownUsageCount: 1, unknownCostCount: 1, legacyUnknownCount: 1 };
    const mappedSnapshots: unknown[] = [];
    for (const stats of [live, cold]) {
      const session = stats.sessionSnapshot("session")!;
      const { registry } = fixture(stats.snapshot(), session.requestLog, stats.modelUsageSnapshot());
      const before = stats.snapshot();
      const mapped = registry.usageSnapshotForSdk({ projectKey: "project", sessionKey: "session" });
      assert.ok(mapped.aggregate);
      const models = registry.modelUsageSnapshotForSdk({ projectKey: "project", sessionKey: "session" });
      assert.equal(mapped.aggregate.totalRequests, 4);
      assert.equal(mapped.aggregate.totalCost, 1);
      assert.deepEqual(mapped.aggregate.completeness, expected);
      const project = registry.usageSnapshotForSdk({ projectKey: "project" });
      assert.ok(project.aggregate);
      assert.deepEqual(project.aggregate.completeness, expected);
      assert.deepEqual(models.models[0]!.completeness, expected);
      assert.deepEqual(models.models[0]!.roles.main!.completeness, { ...expected, unknownUsageCount: 0, unknownCostCount: 0 });
      assert.deepEqual(models.models[0]!.roles.subagent!.completeness, { ...expected, legacyUnknownCount: 0 });
      assert.equal(mapped.requests![1]!.cost!.total, 0);
      assert.equal(mapped.requests![2]!.usageSource, "unknown");
      assert.equal(Object.hasOwn(mapped.requests![2]!, "cost"), false);
      assert.equal(Object.hasOwn(mapped.requests![0]!, "usageSource"), false);
      mappedSnapshots.push(structuredClone({ mapped, models }));
      const run = createQueryWithTransport("unused", { projectKey: "project" }, sdkTransport(registry));
      try {
        const usage = await run.usage();
        assert.equal(usage.totalCostUsd, 1);
        assert.deepEqual(usage.completeness, expected);
        assert.deepEqual(await run.modelUsage(), models);
      } finally { run.close(); }
      mapped.aggregate.completeness!.unknownCostCount = 99;
      models.models[0]!.roles.main!.completeness!.legacyUnknownCount = 99;
      assert.deepEqual(stats.snapshot(), before);
    }
    assert.deepEqual(mappedSnapshots[0], mappedSnapshots[1]);
    assert.equal(readFileSync(journal, "utf8"), raw);
    assert.equal(raw.split("\n")[0], legacyLine);
  } finally {
    try { cold?.dispose(); }
    finally { try { live.dispose(); } finally { rmSync(directory, { recursive: true, force: true }); } }
  }
});
