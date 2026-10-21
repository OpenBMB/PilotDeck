import assert from "node:assert/strict";
import test from "node:test";
import { runProviderDriver, withPilotHome } from "./E-sdk-provider-driver.js";

test("driver restores process environment after successful and failed work", async () => {
  const original = process.env.PILOT_HOME;
  await withPilotHome("/tmp/E-success", async () => assert.equal(process.env.PILOT_HOME, "/tmp/E-success"));
  assert.equal(process.env.PILOT_HOME, original);
  const failure = new Error("fixture failure");
  await assert.rejects(withPilotHome("/tmp/E-failure", async () => { throw failure; }), error => error === failure);
  assert.equal(process.env.PILOT_HOME, original);
});

for (const scenario of ["text", "tool", "cancel"] as const) test(`SDK real adapter fixture ${scenario}`, { timeout: 45000, concurrency: false }, async () => {
  const originalHome = process.env.PILOT_HOME;
  let count = 0;
  const artifact = await runProviderDriver({ mode: "fixture", provider: "local", model: "fixed", url: "https://fixture.invalid/v1", apiKey: "fixture",
    maxRequests: scenario === "tool" ? 2 : 1, maxOutputTokensPerRequest: 256,
    fetch: async (_url, init) => {
      count++; const body = JSON.parse(String(init?.body)); assert.equal(body.stream, true);
      const frame = (delta: unknown, finish: string | null = null, usage?: unknown) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }], ...(usage ? { usage } : {}) })}\n\n`;
      const usage = { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: 0.001 };
      if (scenario === "cancel") {
        const stream = new ReadableStream({ start(controller) {
          controller.enqueue(new TextEncoder().encode(frame({ content: "cancel barrier" })));
          const abort = () => controller.error(init?.signal?.reason ?? new DOMException("cancelled", "AbortError"));
          if (init?.signal?.aborted) abort(); else init?.signal?.addEventListener("abort", abort, { once: true });
        } });
        return new Response(stream, { headers: { "content-type": "text/event-stream" } });
      }
      const tool = scenario === "tool" && count === 1;
      const delta = tool ? { tool_calls: [{ index: 0, id: "natural-read", type: "function", function: { name: "read_file", arguments: '{"file_path":"input.txt"}' } }] }
        : { content: "fixed adapter answer" };
      return new Response(frame(delta) + frame({}, tool ? "tool_calls" : "stop", usage) + "data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
    } }, scenario);
  const identity = (row: { invocationId?: string; attemptId?: string }) => JSON.stringify([row.invocationId, row.attemptId]);
  const ids = artifact.sends.map(identity).sort();
  assert.deepEqual(artifact.stats.map(identity).sort(), ids);
  assert.deepEqual(artifact.trace.records.filter(r => r.name === "provider.attempt.started")
    .map(r => identity({ invocationId: r.correlation.logicalCallId, attemptId: r.correlation.requestId })).sort(), ids);
  for (const row of artifact.stats) {
    const send = artifact.sends.find(s => s.attemptId === row.attemptId)!;
    assert.equal(row.status, send.status); assert.deepEqual(row.usage, JSON.parse(JSON.stringify(send.usage)));
    assert.equal(row.usageSource, send.usageSource); assert.equal(row.provider, "local"); assert.equal(row.model, "fixed");
    if (scenario !== "cancel") { assert.equal(row.costSource, "provider_reported"); assert.equal(row.cost.total, .001); }
  }
  assert.deepEqual(artifact.sdkPage.records.map(r => r.data.entityChange.entity.id).sort(), artifact.sends.map(s => s.attemptId).sort());
  assert.equal(artifact.sdkPage.sourceId, "model.attempt"); assert.equal(artifact.sdkPage.durability, "durable");
  assert.equal(artifact.sdkPage.completeness, "incomplete");
  assert.ok(artifact.sdkPage.reasons.includes("model_stats_not_invocation_history"));
  assert.ok(artifact.sdkPage.reasons.includes("model_stats_trace_mapping_unavailable"));
  assert.ok(artifact.sdkPage.records.every(row => row.data.entityChange.entity.owner === "router.stats"
    && row.correlation.sessionId === artifact.session.id.replaceAll(artifact.root, "[project]")));
  assert.ok(artifact.sdkRows.every(row => row === undefined), "public entity DTO currently omits original accounting; full C contract remains unproven");
  assert.equal(artifact.nativeHistory.entries.filter(e => e.type === "model_invocation_settled").flatMap(e => e.type === "model_invocation_settled" ? e.accounting.attempts : []).length, count);
  assert.equal(process.env.PILOT_HOME, originalHome);
});
