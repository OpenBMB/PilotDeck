import assert from "node:assert/strict";
import test from "node:test";

import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { parseRouterConfig } from "../../src/router/config/parseRouterConfig.js";

const modelConfig = parseModelConfig({
  providers: {
    p: {
      protocol: "openai",
      url: "https://example.test/v1",
      apiKey: "fixture",
      models: { selected: {} },
    },
  },
});

const disabledRouter = {
  enabled: false,
  scenarios: "invalid",
  fallback: "invalid",
  zeroUsageRetry: "invalid",
  transientRetry: "invalid",
  tokenSaver: "invalid",
  autoOrchestrate: "invalid",
  customRouter: "invalid",
};

test("disabled router preserves explicitly enabled stats through the original parser", () => {
  const stats = {
    enabled: true,
    retentionMs: 86_400_000,
    baselineModel: "p/selected",
    modelPricing: { "p/selected": { input: 1, output: 2 } },
  };
  const result = parseRouterConfig({ ...disabledRouter, stats }, modelConfig);
  const original = parseRouterConfig({ stats }, modelConfig);

  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.config?.stats?.enabled, true);
  assert.deepEqual(result.config, { enabled: false, stats: original.config?.stats });
});

test("disabled router preserves explicitly disabled stats", () => {
  const result = parseRouterConfig({ ...disabledRouter, stats: { enabled: false } }, modelConfig);

  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.config?.stats?.enabled, false);
  assert.deepEqual(Object.keys(result.config!), ["enabled", "stats"]);
});

test("disabled router leaves absent stats absent and skips unrelated route settings", () => {
  const result = parseRouterConfig(disabledRouter, modelConfig);

  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(result.config, { enabled: false });
});

test("disabled router retains original invalid stats diagnostics", () => {
  const cases = [
    { stats: "invalid", code: "ROUTER_STATS_INVALID", path: "router.stats" },
    { stats: { enabled: "true" }, code: "ROUTER_STATS_ENABLED_INVALID", path: "router.stats.enabled" },
    { stats: { retentionMs: 0 }, code: "ROUTER_STATS_RETENTION_INVALID", path: "router.stats.retentionMs" },
    { stats: { modelPricing: "invalid" }, code: "ROUTER_STATS_PRICING_INVALID", path: "router.stats.modelPricing" },
    { stats: { baselineModel: {} }, code: "ROUTER_REF_INVALID", path: "router.stats.baselineModel" },
  ];
  for (const { stats, code, path } of cases) {
    const result = parseRouterConfig({ ...disabledRouter, stats }, modelConfig);
    const original = parseRouterConfig({ stats }, modelConfig);

    assert.equal(result.config?.enabled, false);
    assert.deepEqual(result.diagnostics, original.diagnostics);
    assert.deepEqual(result.diagnostics.map(issue => ({ code: issue.code, path: issue.path, severity: issue.severity })), [
      { code, path, severity: "fatal" },
    ]);
  }
});
