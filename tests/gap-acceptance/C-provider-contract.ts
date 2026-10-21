import assert from "node:assert/strict";
import type { RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";

export type LiveAuthorization = Readonly<{
  provider: string;
  model: string;
  serviceIdentity: string;
  serviceVersion: string;
  quotaEvidence: string;
  quotaObservedAt: string;
  remainingRequests: number;
  maxRequests: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  maxOutputTokensPerRequest: number;
  retries: 0;
}>;

/** Admission evidence only: the SDK driver's actual transport owns enforcement. */
export function requireLiveAuthorization(mode: "fixture" | "live" = "fixture", value?: LiveAuthorization): LiveAuthorization | undefined {
  if (mode === "fixture") return undefined;
  assert.equal(mode, "live");
  assert.ok(value, "live requires explicit current quota and batch authorization");
  for (const key of ["provider", "model", "serviceIdentity", "serviceVersion", "quotaEvidence"] as const) {
    assert.ok(typeof value[key] === "string" && value[key].trim(), `missing live ${key}`);
  }
  assert.ok(Number.isFinite(Date.parse(value.quotaObservedAt)), "missing quota observation time");
  for (const key of ["remainingRequests", "maxRequests", "maxInputTokens", "maxOutputTokens", "maxOutputTokensPerRequest"] as const) {
    assert.ok(Number.isSafeInteger(value[key]) && value[key] > 0, `invalid live ${key}`);
  }
  assert.ok(value.maxRequests <= value.remainingRequests, "batch exceeds visible remaining requests");
  assert.ok(value.maxOutputTokensPerRequest <= value.maxOutputTokens, "per-request output exceeds batch cap");
  assert.equal(value.retries, 0, "no automatic paid retries");
  return Object.freeze({ ...value });
}

export type AttemptIdentity = Readonly<{ invocationId: string; attemptId: string }>;
export type ProviderAttempt = AttemptIdentity & Readonly<{
  provider: string;
  model: string;
  status: "completed" | "failed" | "cancelled";
  responseComplete: boolean;
  usage: RouterStatsRecord["usage"];
  usageSource: NonNullable<RouterStatsRecord["usageSource"]>;
}>;

export type ProviderChainEvidence = Readonly<{
  sends: readonly ProviderAttempt[];
  trace: readonly AttemptIdentity[];
  stats: readonly RouterStatsRecord[];
  durable: readonly RouterStatsRecord[];
  sdk: readonly RouterStatsRecord[];
}>;

function identity(row: AttemptIdentity): string {
  assert.ok(row.invocationId?.trim() && row.attemptId?.trim(), "missing original attempt identity");
  return JSON.stringify([row.invocationId, row.attemptId]);
}

/** Each argument must come from its named original boundary, never copies of stats. */
export function assertProviderChain(evidence: ProviderChainEvidence, expected: {
  provider: string; model: string; projectPath: string; sessionId: string; sends: number;
}): void {
  assert.equal(evidence.sends.length, expected.sends);
  assert.ok(expected.sends > 0);
  const ids = evidence.sends.map(identity).sort();
  assert.equal(new Set(ids).size, ids.length, "duplicate actual send identity");
  for (const [boundary, rows] of Object.entries(evidence)) {
    const actual = rows.map(row => identity(row as AttemptIdentity)).sort();
    assert.deepEqual(actual, ids, `${boundary}: missing, foreign or duplicate attempt`);
  }
  const byId = new Map(evidence.sends.map(row => [identity(row), row]));
  for (const boundary of ["stats", "durable", "sdk"] as const) {
    for (const row of evidence[boundary]) {
      const sent = byId.get(identity(row as AttemptIdentity))!;
      assert.equal(sent.provider, expected.provider);
      assert.equal(sent.model, expected.model);
      assert.equal(row.provider, sent.provider);
      assert.equal(row.model, sent.model);
      assert.equal(row.projectPath, expected.projectPath);
      assert.equal(row.sessionId, expected.sessionId);
      assert.equal(row.status, sent.status);
      assert.equal(row.usageSource, sent.usageSource);
      assert.deepEqual(row.usage, sent.usage, `${boundary}: provider usage changed`);
      assert.ok(row.costSource, `${boundary}: missing cost provenance`);
      if (row.usageSource === "unknown") assert.deepEqual(row.usage, {}, "unknown usage fabricated as zero");
      if (row.costSource === "unknown") assert.equal(row.cost, undefined);
      if (row.costSource === "provider_reported") {
        assert.ok(Number.isFinite(sent.usage.nativeCost), "provider cost requires original reported amount");
        assert.equal(row.cost?.total, sent.usage.nativeCost);
      }
      if (sent.status === "cancelled") assert.equal(sent.responseComplete, false, "cancel cannot fabricate complete response");
    }
  }
  assert.deepEqual(evidence.durable, evidence.stats, "cold accounting differs from live stats");
  assert.deepEqual(evidence.sdk, evidence.stats, "SDK accounting differs from original stats");
}
