import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { TelemetrySender } from "../../src/telemetry/sender.js";
import type { AnalyticsEvent } from "../../src/telemetry/types.js";

test("telemetry retries and restored queue preserve eventId for an idempotent local receiver", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "telemetry-delivery-"));
  const received: AnalyticsEvent[][] = [];
  const effects = new Set<string>();
  const server = createServer(async (request, response) => {
    assert.equal(request.method, "POST"); assert.equal(request.url, "/collect");
    assert.equal(request.headers["content-type"], "application/json");
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const batch = JSON.parse(Buffer.concat(chunks).toString()) as AnalyticsEvent[];
    received.push(batch); for (const event of batch) effects.add(event.eventId);
    response.writeHead(received.length < 3 ? 503 : 204); response.end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const config = { enabled: true, baseUrl: `http://127.0.0.1:${address.port}`, flushIntervalMs: 60000,
    batchSize: 20, timeoutMs: 1000, maxRetries: 4, maxQueueSize: 20, queueFilePath: join(root, "queue.jsonl") };
  const event = { schemaVersion: "analytics.v2", eventId: "w6-original-event", eventName: "feature_used",
    occurredAt: new Date().toISOString(), installationId: "controlled-installation", instanceId: "controlled-instance",
    deploymentMode: "unknown", commitHash: "fixture-revision", appVersion: "fixture", platform: process.platform,
    properties: { module: "session", ownerModule: "session", executionKind: "user_session", loopStage: "loop_end", outcome: "success" } } as AnalyticsEvent;
  const first = new TelemetrySender(config);
  let restored: TelemetrySender | undefined;
  try {
    first.enqueue(event); await first.flush(); await first.shutdown();
    assert.equal(received.length, 2);
    assert.equal(JSON.parse((await readFile(config.queueFilePath, "utf8")).trim()).event.eventId, event.eventId);
    restored = new TelemetrySender(config); assert.equal(restored.snapshot().queueDepth, 1);
    await restored.flush(); await restored.shutdown();
    assert.equal(received.length, 3);
    assert.deepEqual(received, [[event], [event], [event]]);
    assert.equal(effects.size, 1);
    assert.equal(restored.snapshot().sent, 1); assert.equal(restored.snapshot().queueDepth, 0);
  } finally {
    await first.shutdown(); await restored?.shutdown();
    server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
