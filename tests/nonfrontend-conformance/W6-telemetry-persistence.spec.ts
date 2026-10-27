import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { TelemetrySender } from "../../src/telemetry/sender.js";
import type { AnalyticsEvent, TelemetryConfig } from "../../src/telemetry/types.js";

test("W6-TEL-01 a failed in-flight batch is durable after shutdown", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "telemetry-persistence-"));
  const queueFilePath = join(root, "queue.jsonl");
  let rejectSend!: (error: Error) => void;
  let entered!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const pending = new Promise<Response>((_resolve, reject) => { rejectSend = reject; });
  const config: TelemetryConfig = { enabled: true, baseUrl: "http://localhost.invalid", flushIntervalMs: 60000,
    batchSize: 1, timeoutMs: 1000, maxRetries: 2, maxQueueSize: 10, queueFilePath };
  const event: AnalyticsEvent = { schemaVersion: "analytics.v2", eventId: "W6-persist-only", eventName: "feature_used",
    occurredAt: new Date().toISOString(), installationId: "isolated", instanceId: "W6", deploymentMode: "source",
    commitHash: "e30d6bd", appVersion: "test", platform: process.platform, properties: { module: "session" } };
  const sender = new TelemetrySender(config, { fetchImpl: (async () => { entered(); return pending; }) as typeof fetch });
  sender.enqueue(event);
  await started;
  const closing = sender.shutdown();
  await new Promise<void>(resolve => setImmediate(resolve));
  rejectSend(new Error("W6-controlled-local-failure"));
  await closing;
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(sender.snapshot().queueDepth, 1, "failed event should still be admitted for retry");
  let persisted: string | undefined;
  try { persisted = await readFile(queueFilePath, "utf8"); } catch {}
  assert.ok(persisted, "failed batch remains only in memory after shutdown; queue.jsonl is missing");
  assert.equal(JSON.parse(persisted.trim()).event.eventId, event.eventId);
});
