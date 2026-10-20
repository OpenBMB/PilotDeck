import assert from "node:assert/strict";
import test from "node:test";
import { streamModelResponse } from "../../../src/agent/loop/model/streamModelResponse.js";
import { createModelCalibrationPolicy } from "../../../src/agent/loop/plugins/builtin/modelCalibrationPolicy.js";
import type { ModelRecoveryDependencies } from "../../../src/agent/loop/recovery/ModelRecoveryContext.js";
import type { ModelBudgetPort } from "../../../src/agent/loop/AgentTurnCapabilities.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalUsage } from "../../../src/model/index.js";
import { requestFingerprint } from "../../../src/model/streaming/requestFingerprint.js";

const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [{ role: "user", content: [{ type: "text", text: "original" }] }] };
const fingerprint = requestFingerprint(request);
const changedFingerprint = requestFingerprint({ ...request, messages: [] });

async function run(events: CanonicalModelEvent[], controller = new AbortController(), cancel = false) {
  const calibrations: Array<{ request: CanonicalModelRequest; usage: CanonicalUsage; estimate: number }> = [];
  const policy = createModelCalibrationPolicy({ modelState: { recordTokenCalibration(candidate: CanonicalModelRequest, usage: CanonicalUsage, estimate: number) {
    calibrations.push({ request: candidate, usage, estimate });
  } } } as unknown as ModelRecoveryDependencies, { estimateRequestInput: () => 80 } as ModelBudgetPort);
  const view = { input: { turn: { sessionId: "s", turnId: "t", messages: [] } }, sessionId: "s", turnId: "t", messages: [], request };
  await policy.hooks!.beforeModel!(view);
  const stream = streamModelResponse({ request, provider: "p", model: "m" }, {
    sessionId: "s", turnId: "t", runId: "run", abortSignal: controller.signal,
  }, { async *stream() { yield* events; if (cancel) controller.abort(new Error("cancelled")); } });
  let next = await stream.next();
  while (!next.done) next = await stream.next();
  const outcome = next.value;
  await policy.hooks!.afterModel!({ ...view, modelOutcome: outcome });
  return { outcome, calibrations };
}

test("two attempts calibrate the matching final fingerprint only with its original assembler usage bucket", async () => {
  const result = await run([
    { type: "request_started", provider: "p", model: "m", requestFingerprint: changedFingerprint, attemptId: "first" },
    { type: "usage", usageMode: "snapshot", attemptId: "first", usage: { inputTokens: 900, outputTokens: 9, totalTokens: 909 } },
    { type: "request_started", provider: "p", model: "m", requestFingerprint: fingerprint, attemptId: "last" },
    { type: "usage", usageMode: "snapshot", attemptId: "last", usage: { inputTokens: 100, outputTokens: 10, totalTokens: 110 } },
    { type: "message_end", finishReason: "stop" },
  ]);
  assert.equal(result.outcome.assembled.usage?.inputTokens, 1000);
  assert.equal(result.outcome.assembled.usage?.totalTokens, 1019);
  assert.equal(result.calibrations.length, 1);
  assert.equal(result.calibrations[0]!.usage.inputTokens, 100);
  assert.equal(result.calibrations[0]!.usage.totalTokens, 110);
  assert.equal(result.calibrations[0]!.estimate, 80);
  assert.deepEqual(result.calibrations[0]!.request, request);
});

test("legacy multiple attempts preserve total usage but cannot calibrate the last fingerprint", async () => {
  const result = await run([
    { type: "request_started", provider: "p", model: "m", requestFingerprint: changedFingerprint },
    { type: "usage", usage: { inputTokens: 900 } },
    { type: "request_started", provider: "p", model: "m", requestFingerprint: fingerprint },
    { type: "usage", usage: { inputTokens: 100 } },
  ]);
  assert.equal(result.outcome.assembled.usage?.inputTokens, 1000);
  assert.equal(result.calibrations.length, 0);
});

for (const tagged of [false, true]) {
  test(`one ${tagged ? "scoped" : "legacy"} attempt retains legitimate calibration`, async () => {
    const result = await run([
      { type: "request_started", provider: "p", model: "m", requestFingerprint: fingerprint, ...(tagged ? { attemptId: "one" } : {}) },
      { type: "usage", usage: { inputTokens: 100 }, ...(tagged ? { usageMode: "snapshot", attemptId: "one" } : {}) },
    ]);
    assert.equal(result.calibrations.length, 1);
    assert.equal(result.calibrations[0]!.usage.inputTokens, 100);
  });
}

test("cancelled stream preserves reported usage and skips calibration even when the stream returns normally", async () => {
  const result = await run([
    { type: "request_started", provider: "p", model: "m", requestFingerprint: fingerprint, attemptId: "one" },
    { type: "usage", usageMode: "snapshot", attemptId: "one", usage: { inputTokens: 100 } },
  ], new AbortController(), true);
  assert.equal(result.outcome.type, "completed");
  assert.equal(result.outcome.assembled.usage?.inputTokens, 100);
  assert.equal(result.calibrations.length, 0);
});

test("unmatched, mixed and reused attempt identities never calibrate aggregate usage", async () => {
  const start: CanonicalModelEvent = { type: "request_started", provider: "p", model: "m", requestFingerprint: fingerprint, attemptId: "one" };
  const usage: CanonicalModelEvent = { type: "usage", usageMode: "snapshot", attemptId: "one", usage: { inputTokens: 100 } };
  for (const events of [
    [start, { ...usage, attemptId: "other" }],
    [start, usage, { type: "usage", usage: { inputTokens: 900 } }],
    [start, usage, start, usage],
    [start, usage, start, usage, { ...start, attemptId: "last" }, { ...usage, attemptId: "last" }],
    [usage, start],
    [{ ...start, requestFingerprint: changedFingerprint }, usage],
  ] satisfies CanonicalModelEvent[][]) {
    const result = await run(events);
    assert.ok(result.outcome.assembled.usage?.inputTokens);
    assert.equal(result.calibrations.length, 0);
  }
});
