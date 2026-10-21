import assert from "node:assert/strict";
import test from "node:test";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";
import type { LiveAuthorization } from "./C-provider-contract.js";

const authorization: LiveAuthorization = {
  provider: "local", model: "fixed", serviceIdentity: "fixture only", serviceVersion: "1",
  quotaEvidence: "test evidence, not live authorization", quotaObservedAt: "2026-10-21T00:00:00Z",
  remainingRequests: 4, maxRequests: 4, maxInputTokens: 400, maxOutputTokens: 1024,
  maxOutputTokensPerRequest: 256, retries: 0,
};
const route = { provider: "local", model: "fixed" };

test("one admission spans text/tool/cancel and cannot reset counters between runs", () => {
  const batch = createM1BatchAdmission(authorization);
  for (const scenario of ["text", "tool", "tool", "cancel"] as const) batch.admit(scenario, route, 100, 256);
  assert.deepEqual(batch.snapshot(), { requests: 4, inputTokens: 400, reservedOutputTokens: 1024,
    scenarios: { text: 1, tool: 2, cancel: 1 }, stopped: false });
  const before = batch.snapshot();
  assert.throws(() => batch.admit("text", route, 0, 1), /cap reached/);
  assert.deepEqual(batch.snapshot(), before);
});

test("admission rejects route, total input/output and unknown bounds before transport reservation", () => {
  for (const [changes, bound, output, selectedRoute] of [
    [{ maxInputTokens: 99 }, 100, 10, route],
    [{ maxOutputTokens: 256 }, 1, 256, route],
    [{}, NaN, 1, route], [{}, 1, 257, route], [{}, 1, 1, { ...route, model: "other" }],
  ] as const) {
    const batch = createM1BatchAdmission({ ...authorization, ...changes });
    if ("maxOutputTokens" in changes) batch.admit("tool", route, 1, 256);
    const before = batch.snapshot();
    assert.throws(() => batch.admit("tool", selectedRoute, bound, output));
    assert.deepEqual(batch.snapshot(), before);
  }
});

test("failed or unknown effect stops batch without releasing a possibly charged reservation", () => {
  const batch = createM1BatchAdmission(authorization);
  batch.admit("text", route, 10, 128);
  batch.stop();
  assert.throws(() => batch.admit("tool", route, 10, 256), /batch stopped/);
  assert.equal(batch.snapshot().requests, 1);
  assert.equal(batch.snapshot().reservedOutputTokens, 128);
  assert.throws(() => createM1BatchAdmission({ ...authorization, maxRequests: 5, remainingRequests: 5 }), /at most four/);
});
