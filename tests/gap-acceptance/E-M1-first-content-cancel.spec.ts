import assert from "node:assert/strict";
import test from "node:test";
import { runProviderDriver } from "./E-sdk-provider-driver.js";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";

test("first real content delta aborts original transport and releases original reader without network", { timeout: 60000 }, async () => {
  const authorization = { provider: "fixture", model: "fixed", serviceIdentity: "in-memory first-content SSE",
    serviceVersion: "fixture", quotaEvidence: "synthetic cap", quotaObservedAt: new Date().toISOString(),
    remainingRequests: 4, maxRequests: 4, maxInputTokens: 262144, maxOutputTokens: 1024,
    maxOutputTokensPerRequest: 256, retries: 0 as const };
  let fetches = 0; let underlyingCancelled = false;
  const artifact = await runProviderDriver({ mode: "live", protocol: "openai", provider: "fixture", model: "fixed",
    url: "https://fixture.invalid/v1", apiKey: "fixture", maxRequests: 1, maxOutputTokensPerRequest: 256,
    authorization, batchAdmission: createM1BatchAdmission(authorization), cancelAtFirstContent: true,
    inputTokenUpperBound: async body => Buffer.byteLength(JSON.stringify(body)),
    fetch: async () => {
      fetches++;
      return new Response(new ReadableStream({ start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n'));
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"first actual content"}}]}\n\n'));
      }, cancel() { underlyingCancelled = true; } }), { headers: { "content-type": "text/event-stream" } });
    } }, "cancel");
  assert.equal(fetches, 1); assert.equal(underlyingCancelled, true);
  assert.equal(artifact.result.status, "aborted");
  assert.equal(artifact.cancellation.firstContent, true);
  assert.equal(artifact.cancellation.originalSignalAborted, true);
  assert.equal(artifact.cancellation.readerCancelCalls, 1);
  assert.equal(artifact.cancellation.readerCancelSettled, 1);
  assert.equal(artifact.cancellation.readerReleaseCalls, 1);
  assert.equal(artifact.sends[0].status, "cancelled");
  assert.equal(artifact.sends[0].responseComplete, false);
});
