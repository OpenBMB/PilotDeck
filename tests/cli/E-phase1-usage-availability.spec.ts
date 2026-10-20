import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import type { RouterStatsPort } from "../../src/router/usage/RouterUsageObserver.js";
import { createQueryWithTransport } from "../../packages/sdk/src/client.js";
import type { GatewayTransportClient } from "../../packages/sdk/src/transport.js";

function registryFor(resolveStats: (project?: string) => RouterStatsPort) {
  const registry = Object.create(ProjectRuntimeRegistry.prototype) as ProjectRuntimeRegistry;
  registry.resolve = project => ({ router: { stats: resolveStats(project) } }) as ReturnType<ProjectRuntimeRegistry["resolve"]>;
  return registry;
}

function transportFor(snapshot: (method: string, params: Record<string, unknown>) => unknown): GatewayTransportClient {
  return {
    async connect() { return { mode: "remote", capabilities: ["usage_snapshot", "model_usage_snapshot"] }; },
    async request(method, params) {
      if (method === "new_session") return { sessionKey: "session" };
      if (method === "resume_session") return { sessionKey: (params as { sessionKey: string }).sessionKey };
      return JSON.parse(JSON.stringify(snapshot(method, (params ?? {}) as Record<string, unknown>)));
    },
    stream() { return { async *[Symbol.asyncIterator]() {} }; },
    close() {},
  };
}

function query(registry: ProjectRuntimeRegistry, projectKey: string, sessionId = "session") {
  return createQueryWithTransport("unused", { projectKey, sessionId }, transportFor((method, params) => {
    assert.equal(params.projectKey, projectKey);
    assert.equal(params.sessionKey, sessionId);
    if (method === "usage_snapshot") return registry.usageSnapshotForSdk(params);
    assert.equal(method, "model_usage_snapshot");
    return registry.modelUsageSnapshotForSdk(params);
  }));
}

test("usage availability preserves real collector project/session isolation, known zero, and cold facts", async () => {
  const directory = mkdtempSync(join(tmpdir(), "E-usage-availability-"));
  const collectors: TokenStatsCollector[] = [];
  try {
    const projects = ["one", "two"];
    const live = new Map(projects.map((project, index) => {
      const stats = new TokenStatsCollector({ enabled: true, filePath: join(directory, project, "stats.json") });
      collectors.push(stats);
      for (const [sessionId, cost] of [["session", index === 0 ? 0 : 0.75], ["other", 2]] as const) {
        stats.observe({ sessionId, projectPath: project, provider: "test", model: "model",
          scenarioType: "explicit", resolvedFrom: "explicit", role: "main", usageSource: "provider",
          usage: { inputTokens: cost === 0 ? 0 : 7, outputTokens: 0, nativeCost: cost },
          startedAt: "2026-10-20T00:00:00Z", endedAt: "2026-10-20T00:00:01Z" });
      }
      return [project, stats];
    }));
    const cold = new Map(projects.map(project => {
      const stats = new TokenStatsCollector({ enabled: true, filePath: join(directory, project, "stats.json") });
      collectors.push(stats);
      return [project, stats];
    }));
    const views: unknown[] = [];
    for (const source of [live, cold]) {
      const registry = registryFor(project => source.get(project!)!);
      const view = [];
      for (const [index, projectKey] of projects.entries()) {
        const expected = index === 0 ? 0 : 0.75;
        const input = { projectKey, sessionKey: "session" };
        const usage = registry.usageSnapshotForSdk(input);
        assert.equal(usage.scope, "session");
        assert.equal(usage.sessionId, "session");
        assert.equal(usage.availability, "available");
        assert.ok(usage.aggregate);
        assert.equal(usage.aggregate.totalCost, expected);
        assert.equal(usage.aggregate.totalRequests, 1);
        const models = registry.modelUsageSnapshotForSdk(input);
        assert.equal(models.availability, "available");
        assert.equal(models.models[0]!.totalCost, expected);
        const project = registry.usageSnapshotForSdk({ projectKey });
        assert.ok(project.aggregate);
        assert.equal(project.scope, "project");
        assert.equal(project.availability, "available");
        assert.equal(project.sessionId, undefined);
        assert.equal(project.aggregate.totalCost, expected + 2);
        const projectModels = registry.modelUsageSnapshotForSdk({ projectKey });
        assert.equal(projectModels.scope, "project");
        assert.equal(projectModels.availability, "available");
        assert.equal(projectModels.models[0]!.totalCost, expected + 2);
        const run = query(registry, projectKey);
        try {
          const sdkUsage = await run.usage();
          assert.equal(sdkUsage.scope, "session");
          assert.equal(sdkUsage.sessionId, "session");
          assert.equal(sdkUsage.availability, "available");
          assert.equal(sdkUsage.totalCostUsd, expected);
          assert.deepEqual(await run.modelUsage(), models);
        } finally { run.close(); }
        const missing = { projectKey, sessionKey: "missing" };
        assert.deepEqual(registry.usageSnapshotForSdk(missing), {
          scope: "session", sessionId: "missing", availability: "unavailable",
        });
        assert.deepEqual(registry.modelUsageSnapshotForSdk(missing), {
          scope: "session", sessionId: "missing", availability: "unavailable", models: [],
        });
        const missingRun = query(registry, projectKey, "missing");
        try {
          const sdkUsage = await missingRun.usage();
          assert.equal(sdkUsage.availability, "unavailable");
          assert.equal(sdkUsage.totalCostUsd, undefined);
          assert.equal(sdkUsage.totalRequests, undefined);
          assert.equal(sdkUsage.inputTokens, undefined);
          assert.equal(sdkUsage.outputTokens, undefined);
          assert.equal(Object.hasOwn(sdkUsage, "totalCost"), false);
          assert.equal((await missingRun.modelUsage()).availability, "unavailable");
        } finally { missingRun.close(); }
        view.push({ usage, models, project, projectModels });
      }
      views.push(view);
    }
    assert.deepEqual(views[0], views[1]);
    const stats = live.get("one")!;
    const partial = registryFor(() => ({
      snapshot: stats.snapshot.bind(stats), sessionSnapshot: stats.sessionSnapshot.bind(stats),
      observe: stats.observe.bind(stats), flush: stats.flush.bind(stats), dispose() {},
    }));
    assert.equal(partial.usageSnapshotForSdk({ sessionKey: "session" }).availability, "available");
    assert.deepEqual(partial.modelUsageSnapshotForSdk({ sessionKey: "session" }), {
      scope: "session", sessionId: "session", availability: "unavailable", models: [],
    });
  } finally {
    for (const stats of collectors) stats.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("missing optional stats capabilities do not fabricate session facts or project model availability", () => {
  const stats = new TokenStatsCollector({ enabled: false });
  try {
    const registry = registryFor(() => ({ observe() {}, snapshot: () => stats.snapshot(), async flush() {}, dispose() {} }));
    assert.deepEqual(registry.usageSnapshotForSdk({ sessionKey: "missing" }), {
      scope: "session", sessionId: "missing", availability: "unavailable",
    });
    assert.deepEqual(registry.modelUsageSnapshotForSdk({ sessionKey: "missing" }), {
      scope: "session", sessionId: "missing", availability: "unavailable", models: [],
    });
    assert.equal(registry.usageSnapshotForSdk({}).availability, "available");
    assert.deepEqual(registry.modelUsageSnapshotForSdk({}), { scope: "project", availability: "unavailable", models: [] });
    const modelOnly = registryFor(() => ({ snapshot: () => stats.snapshot(),
      modelUsageSnapshot() { assert.fail("Session data cannot be certified without sessionSnapshot"); },
      observe() {}, async flush() {}, dispose() {},
    }));
    assert.equal(modelOnly.modelUsageSnapshotForSdk({ sessionKey: "missing" }).availability, "unavailable");
  } finally { stats.dispose(); }
});

test("SDK preserves undeclared legacy availability and ignores amounts explicitly marked unavailable", async () => {
  for (const unavailable of [false, true]) {
    const run = createQueryWithTransport("unused", { projectKey: "legacy" }, transportFor(method => {
      if (method === "usage_snapshot") return { scope: "project", aggregate: { totalInputTokens: 7, totalCost: 2 },
        ...(unavailable ? { availability: "unavailable" } : {}) };
      assert.equal(method, "model_usage_snapshot");
      return { scope: "project", models: [], ...(unavailable ? { availability: "unavailable" } : {}) };
    }));
    try {
      const usage = await run.usage();
      const models = await run.modelUsage();
      assert.equal(usage.scope, "project");
      assert.equal(usage.totalCostUsd, unavailable ? undefined : 2);
      assert.equal(usage.inputTokens, unavailable ? undefined : 7);
      assert.equal(Object.hasOwn(usage, "availability"), unavailable);
      assert.equal(Object.hasOwn(models, "availability"), unavailable);
      assert.equal(usage.availability, unavailable ? "unavailable" : undefined);
    } finally { run.close(); }
  }
});
