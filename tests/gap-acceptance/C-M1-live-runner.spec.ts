import assert from "node:assert/strict";
import test from "node:test";
import { runAuthorizedM1 } from "./C-M1-live-runner.js";
import type { runProviderDriver } from "./E-sdk-provider-driver.js";
import type { LiveAuthorization } from "./C-provider-contract.js";
import type { M1BatchAdmission } from "./C-M1-batch-admission.js";

const authorization: LiveAuthorization = { provider: "local", model: "fixed", serviceIdentity: "test only",
  serviceVersion: "1", quotaEvidence: "not live approval", quotaObservedAt: "2026-10-21T00:00:00Z",
  remainingRequests: 4, maxRequests: 4, maxInputTokens: 400, maxOutputTokens: 1024,
  maxOutputTokensPerRequest: 256, retries: 0 };
const source = { provider: "local", model: "fixed", protocol: "anthropic" as const, url: "https://fixture.invalid",
  apiKey: "fixture", fetch: async () => { throw new Error("test must never send"); }, authorization,
  maxOutputTokensPerRequest: 256, inputTokenUpperBound: async () => 100 };
const emptyArtifact = {} as Awaited<ReturnType<typeof runProviderDriver>>;

test("explicit runner shares one batch across 1/2/1 and supplies the approved protocol/deadline", async () => {
  const calls: string[] = []; const batches: M1BatchAdmission[] = [];
  const driver: typeof runProviderDriver = async (selected, scenario) => {
    assert.equal(selected.mode, "live"); assert.equal(selected.protocol, "anthropic");
    assert.equal(selected.timeoutMs, 45000); assert.ok(selected.batchAdmission);
    calls.push(scenario); batches.push(selected.batchAdmission);
    for (let index = 0; index < selected.maxRequests; index++) selected.batchAdmission.admit(scenario, selected, 100, 256);
    return emptyArtifact;
  };
  const result = await runAuthorizedM1(source, driver);
  assert.deepEqual(calls, ["text", "tool", "cancel"]);
  assert.ok(batches.every(batch => batch === batches[0]));
  assert.equal(result.admission.requests, 4); assert.equal(result.admission.inputTokens, 400);
  assert.equal(result.admission.reservedOutputTokens, 1024);
});

test("missing authorization or exact-body bound rejects before loading or calling the driver", async () => {
  let calls = 0;
  const driver: typeof runProviderDriver = async () => { calls++; return emptyArtifact; };
  await assert.rejects(runAuthorizedM1({ ...source, authorization: undefined }, driver));
  await assert.rejects(runAuthorizedM1({ ...source, inputTokenUpperBound: undefined }, driver));
  await assert.rejects(runAuthorizedM1({ ...source, model: "foreign" }, driver));
  assert.equal(calls, 0);
});

test("unknown effect stops later scenarios and preserves the original error and reservation", async () => {
  const failure = new Error("unknown provider effect"); let calls = 0; let batch: M1BatchAdmission | undefined;
  const driver: typeof runProviderDriver = async (selected, scenario) => {
    calls++; batch = selected.batchAdmission!; batch.admit(scenario, selected, 100, 256); throw failure;
  };
  await assert.rejects(runAuthorizedM1(source, driver), error => error === failure);
  assert.equal(calls, 1); assert.equal(batch!.snapshot().stopped, true);
  assert.equal(batch!.snapshot().requests, 1);
});
