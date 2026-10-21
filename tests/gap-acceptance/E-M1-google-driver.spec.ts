import assert from "node:assert/strict";
import test from "node:test";
import { runProviderDriver } from "./E-sdk-provider-driver.js";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("original Google SDK wire passes through exact send admission and restores global fetch", { timeout: 60000 }, async () => {
  const previous = globalThis.fetch;
  const authorization = { provider: "fixture", model: "fixed", serviceIdentity: "in-memory Google SSE",
    serviceVersion: "fixture", quotaEvidence: "synthetic cap", quotaObservedAt: new Date().toISOString(),
    remainingRequests: 1, maxRequests: 1, maxInputTokens: 65536, maxOutputTokens: 256,
    maxOutputTokensPerRequest: 256, retries: 0 as const };
  let calls = 0;
  const artifact = await runProviderDriver({ mode: "live", protocol: "google", provider: "fixture", model: "fixed",
    url: "https://fixture.invalid/v1beta", apiKey: "fixture", maxRequests: 1, maxOutputTokensPerRequest: 256,
    authorization, batchAdmission: createM1BatchAdmission(authorization),
    inputTokenUpperBound: async body => Buffer.byteLength(JSON.stringify(body)),
    fetch: async url => {
      calls++; assert.match(String(url), /\/v1beta\/models\/fixed:streamGenerateContent/);
      return new Response('data: {"candidates":[{"content":{"role":"model","parts":[{"text":"fixture answer"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":7,"candidatesTokenCount":2,"totalTokenCount":9}}\n\n',
        { headers: { "content-type": "text/event-stream" } });
    } }, "text");
  assert.equal(calls, 1); assert.equal(artifact.rawSends.length, 1);
  assert.equal(artifact.result.status, "completed"); assert.equal(globalThis.fetch, previous);
});

test("Google SDK stalled original stream receives whole invocation deadline without another send", { timeout: 15000 }, async () => {
  const previous = globalThis.fetch;
  const evidence = await mkdtemp(join(tmpdir(), "E-M1-google-deadline-"));
  const previousEvidence = process.env.E_ACCEPTANCE_EVIDENCE;
  process.env.E_ACCEPTANCE_EVIDENCE = evidence;
  let calls = 0; let aborted = false;
  try {
    await assert.rejects(runProviderDriver({ mode: "fixture", protocol: "google", provider: "fixture", model: "fixed",
      url: "https://fixture.invalid/v1beta", apiKey: "fixture", maxRequests: 1, maxOutputTokensPerRequest: 256, timeoutMs: 100,
      fetch: async (_url, init) => {
        calls++; assert.ok(init?.signal);
        return new Response(new ReadableStream({ start(controller) {
          const stop = () => { aborted = true; controller.error(init!.signal!.reason); };
          if (init!.signal!.aborted) stop(); else init!.signal!.addEventListener("abort", stop, { once: true });
        } }), { headers: { "content-type": "text/event-stream" } });
      } }, "text"));
    assert.equal(calls, 1); assert.equal(aborted, true); assert.equal(globalThis.fetch, previous);
    const failure = JSON.parse(await readFile(join(evidence, "E-sdk-provider-text-failure.json"), "utf8"));
    assert.deepEqual(failure.deadline, { timeoutMs: 100, expired: true, signalAborted: true });
  } finally {
    if (previousEvidence === undefined) delete process.env.E_ACCEPTANCE_EVIDENCE;
    else process.env.E_ACCEPTANCE_EVIDENCE = previousEvidence;
  }
});
