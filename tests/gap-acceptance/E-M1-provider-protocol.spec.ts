import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runProviderDriver, redactProviderEvidence } from "./E-sdk-provider-driver.js";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";

test("M1 Anthropic driver uses explicit wire and one four-send admission with synthetic authorization only", { timeout: 60000 }, async () => {
  const authorization = { provider: "fixture", model: "fixed", serviceIdentity: "in-memory fetch fixture, never network",
    serviceVersion: "fixture", quotaEvidence: "synthetic unit-test budget", quotaObservedAt: new Date().toISOString(),
    remainingRequests: 4, maxRequests: 4, maxInputTokens: 400000, maxOutputTokens: 1024,
    maxOutputTokensPerRequest: 256, retries: 0 as const };
  const batchAdmission = createM1BatchAdmission(authorization);
  let sends = 0;
  for (const scenario of ["text", "tool", "cancel"] as const) {
    let count = 0;
    const artifact = await runProviderDriver({ mode: "live", protocol: "anthropic", provider: "fixture", model: "fixed",
      url: "https://fixture.invalid", apiKey: "fixture", timeoutMs: 45000,
      maxRequests: scenario === "tool" ? 2 : 1, maxOutputTokensPerRequest: 256,
      authorization, batchAdmission, inputTokenUpperBound: async body => JSON.stringify(body).length,
      fetch: async (url, init) => {
        sends++; count++;
        assert.match(String(url), /\/messages$/);
        const body = JSON.parse(String(init?.body));
        assert.equal(body.model, "fixed"); assert.equal(body.max_tokens, 256); assert.equal(body.stream, true);
        const event = (type: string, data: unknown) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
        const start = event("message_start", { type: "message_start", message: { id: `message-${sends}`, type: "message",
          role: "assistant", model: "fixed", content: [], usage: { input_tokens: 7, output_tokens: 0 } } });
        const tool = scenario === "tool" && count === 1;
        const content = tool
          ? event("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "read-once", name: "read_file", input: {} } })
            + event("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"file_path":"input.txt"}' } })
          : event("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } })
            + event("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "fixture answer" } });
        if (scenario === "cancel") {
          return new Response(new ReadableStream({ start(controller) {
            controller.enqueue(new TextEncoder().encode(start + content));
            const abort = () => controller.error(init?.signal?.reason);
            if (init?.signal?.aborted) abort(); else init?.signal?.addEventListener("abort", abort, { once: true });
          } }), { headers: { "content-type": "text/event-stream" } });
        }
        return new Response(start + content + event("content_block_stop", { type: "content_block_stop", index: 0 })
          + event("message_delta", { type: "message_delta", delta: { stop_reason: tool ? "tool_use" : "end_turn" }, usage: { output_tokens: 2 } })
          + event("message_stop", { type: "message_stop" }), { headers: { "content-type": "text/event-stream" } });
      } }, scenario);
    assert.equal(artifact.protocol, "anthropic");
    assert.equal(artifact.isolation.sharedContainsProject, false);
    await assert.rejects(readFile(join(artifact.root, "pilotdeck.yaml")), { code: "ENOENT" });
    await assert.rejects(readFile(join(artifact.root, "home", "pilotdeck.yaml")), { code: "ENOENT" });
  }
  assert.equal(sends, 4);
  assert.deepEqual(batchAdmission.snapshot().scenarios, { text: 1, tool: 2, cancel: 1 });
  assert.equal(batchAdmission.snapshot().reservedOutputTokens, 1024);
  let extraFetches = 0;
  await assert.rejects(runProviderDriver({ mode: "live", protocol: "anthropic", provider: "fixture", model: "fixed",
    url: "https://fixture.invalid", apiKey: "fixture", maxRequests: 1, maxOutputTokensPerRequest: 256,
    authorization, batchAdmission, inputTokenUpperBound: async () => 1,
    fetch: async () => { extraFetches++; throw new Error("must not send"); } }, "text"));
  assert.equal(extraFetches, 0); assert.equal(batchAdmission.snapshot().stopped, true);
});

test("M1 driver requires explicit live authorization before constructing a provider", async () => {
  let sends = 0;
  await assert.rejects(runProviderDriver({ mode: "live", provider: "fixture", model: "fixed", url: "https://fixture.invalid",
    apiKey: "fixture", maxRequests: 1, maxOutputTokensPerRequest: 1,
    fetch: async () => { sends++; throw new Error("must not send"); } }, "text"), /explicit current quota/);
  assert.equal(sends, 0);
});

test("M1 evidence masks selected credential and endpoint without changing attempt identity", () => {
  const output = redactProviderEvidence({ attemptId: "attempt-1", nested: [{ text: "secret-key at https://service.invalid" }] },
    { apiKey: "secret-key", url: "https://service.invalid" });
  assert.equal(output.attemptId, "attempt-1");
  assert.deepEqual(output.nested, [{ text: "[redacted] at [redacted]" }]);
});

test("M1 failed transport retains spent admission and redacted failure evidence without another send", { timeout: 60000 }, async () => {
  const previous = process.env.E_ACCEPTANCE_EVIDENCE;
  const evidence = await mkdtemp(join(tmpdir(), "E-M1-failed-send-"));
  process.env.E_ACCEPTANCE_EVIDENCE = evidence;
  const authorization = { provider: "fixture", model: "fixed", serviceIdentity: "in-memory failed transport",
    serviceVersion: "fixture", quotaEvidence: "synthetic unit-test budget", quotaObservedAt: new Date().toISOString(),
    remainingRequests: 4, maxRequests: 4, maxInputTokens: 400000, maxOutputTokens: 1024,
    maxOutputTokensPerRequest: 256, retries: 0 as const };
  const batchAdmission = createM1BatchAdmission(authorization);
  let sends = 0;
  try {
    await assert.rejects(runProviderDriver({ mode: "live", protocol: "openai", provider: "fixture", model: "fixed",
      url: "https://fixture.invalid", apiKey: "selected-test-key", maxRequests: 1, maxOutputTokensPerRequest: 256,
      authorization, batchAdmission, inputTokenUpperBound: async () => 100,
      fetch: async () => { sends++; throw new Error("transport selected-test-key https://fixture.invalid"); } }, "text"));
    assert.equal(sends, 1);
    assert.equal(batchAdmission.snapshot().requests, 1);
    assert.equal(batchAdmission.snapshot().reservedOutputTokens, 256);
    assert.equal(batchAdmission.snapshot().stopped, true);
    const text = await readFile(join(evidence, "E-sdk-provider-text-failure.json"), "utf8");
    assert.ok(!text.includes("selected-test-key"));
    assert.ok(!text.includes("https://fixture.invalid"));
    const artifact = JSON.parse(text);
    assert.equal(artifact.rawSends.length, 1);
    assert.equal(artifact.admittedInput, 100);
    assert.equal(artifact.batchAdmission.requests, 1);
    await assert.rejects(readFile(join(artifact.root, "pilotdeck.yaml")), { code: "ENOENT" });
    await assert.rejects(readFile(join(artifact.root, "home", "pilotdeck.yaml")), { code: "ENOENT" });
  } finally {
    if (previous === undefined) delete process.env.E_ACCEPTANCE_EVIDENCE;
    else process.env.E_ACCEPTANCE_EVIDENCE = previous;
  }
});
