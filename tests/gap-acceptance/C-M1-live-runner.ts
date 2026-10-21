import assert from "node:assert/strict";
import type { ProviderSource, runProviderDriver } from "./E-sdk-provider-driver.js";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";
import { requireLiveAuthorization } from "./C-provider-contract.js";

/** Explicit invocation only. No environment/default-route discovery or top-level sends. */
export async function runAuthorizedM1(source: Omit<ProviderSource, "mode" | "maxRequests" | "batchAdmission">,
  run?: typeof runProviderDriver) {
  const authorization = requireLiveAuthorization("live", source.authorization)!;
  assert.ok(source.protocol, "explicit protocol required");
  assert.equal(source.provider, authorization.provider);
  assert.equal(source.model, authorization.model);
  assert.ok(source.inputTokenUpperBound, "service-approved exact-body bound required");
  assert.ok(source.maxOutputTokensPerRequest <= authorization.maxOutputTokensPerRequest);
  const batch = createM1BatchAdmission(authorization);
  const driver = run ?? (await import("./E-sdk-provider-driver.js")).runProviderDriver;
  const artifacts = [];
  try {
    for (const [scenario, maxRequests] of [["text", 1], ["tool", 2], ["cancel", 1]] as const) {
      artifacts.push(await driver({ ...source, mode: "live", timeoutMs: 45000, maxRequests, batchAdmission: batch }, scenario));
    }
    return { artifacts, admission: batch.snapshot() };
  } catch (error) { batch.stop(); throw error; }
}
