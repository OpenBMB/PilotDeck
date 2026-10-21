import assert from "node:assert/strict";
import { requireLiveAuthorization, type LiveAuthorization } from "./C-provider-contract.js";

export type M1Scenario = "text" | "tool" | "cancel";
const scenarioCaps = { text: 1, tool: 2, cancel: 1 } as const;

/** Test-driver admission only; no production accounting, refunds or cost guarantee. */
export function createM1BatchAdmission(input: LiveAuthorization) {
  const authorization = requireLiveAuthorization("live", input)!;
  assert.ok(authorization.maxRequests <= 4, "M1 fixed package permits at most four sends");
  let requests = 0, inputTokens = 0, reservedOutputTokens = 0;
  let stopped = false;
  const scenarios = { text: 0, tool: 0, cancel: 0 };
  return Object.freeze({
    authorization,
    admit(scenario: M1Scenario, route: { provider: string; model: string }, inputUpperBound: number, outputCap: number) {
      assert.equal(stopped, false, "batch stopped; no implicit restart");
      assert.equal(route.provider, authorization.provider);
      assert.equal(route.model, authorization.model);
      assert.ok(Object.hasOwn(scenarioCaps, scenario), "unknown scenario");
      assert.ok(Number.isSafeInteger(inputUpperBound) && inputUpperBound >= 0, "exact-body conservative input bound required");
      assert.ok(Number.isSafeInteger(outputCap) && outputCap > 0 && outputCap <= authorization.maxOutputTokensPerRequest);
      assert.ok(scenarios[scenario] < scenarioCaps[scenario], "scenario send cap reached");
      assert.ok(requests < authorization.maxRequests, "batch send cap reached");
      assert.ok(inputTokens + inputUpperBound <= authorization.maxInputTokens, "batch input cap reached");
      assert.ok(reservedOutputTokens + outputCap <= authorization.maxOutputTokens, "batch output reserve exhausted");
      requests++;
      scenarios[scenario]++;
      inputTokens += inputUpperBound;
      reservedOutputTokens += outputCap;
    },
    stop() { stopped = true; },
    snapshot() { return { requests, inputTokens, reservedOutputTokens, scenarios: { ...scenarios }, stopped }; },
  });
}

export type M1BatchAdmission = ReturnType<typeof createM1BatchAdmission>;
