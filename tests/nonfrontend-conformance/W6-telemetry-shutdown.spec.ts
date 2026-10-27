import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { TelemetrySender } from "../../src/telemetry/sender.js";
import type { AnalyticsEvent, TelemetryConfig } from "../../src/telemetry/types.js";

test("W6-TEL-01 shutdown waits for an admitted batch and persists a failed send", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "telemetry-shutdown-"));
  const queueFilePath = join(root, "queue.jsonl");
  let rejectSend!: (reason: Error) => void;
  let entered!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const send = new Promise<Response>((_resolve, reject) => { rejectSend = reject; });
  const config: TelemetryConfig = { enabled: true, baseUrl: "http://localhost.invalid", flushIntervalMs: 60000,
    batchSize: 1, timeoutMs: 1000, maxRetries: 2, maxQueueSize: 10, queueFilePath };
  const event: AnalyticsEvent = { schemaVersion: "analytics.v2", eventId: "W6-only", eventName: "feature_used",
    occurredAt: new Date().toISOString(), installationId: "isolated", instanceId: "W6", deploymentMode: "source",
    commitHash: "e30d6bd", appVersion: "test", platform: process.platform, properties: { module: "session" } };
  const sender = new TelemetrySender(config, { fetchImpl: (async () => { entered(); return send; }) as typeof fetch });
  sender.enqueue(event);
  await started;
  let shutdownReturned = false;
  const closing = sender.shutdown().then(() => { shutdownReturned = true; });
  await new Promise<void>(resolve => setImmediate(resolve));
  const returnedBeforeBatchSettled = shutdownReturned;
  rejectSend(new Error("deterministic local failed send"));
  await closing;
  await new Promise<void>(resolve => setImmediate(resolve));
  let saved = "";
  try { saved = await readFile(queueFilePath, "utf8"); } catch { /* Recorded as missing, not repaired by another shutdown. */ }
  assert.equal(returnedBeforeBatchSettled, false, "shutdown resolved before the in-flight batch settled");
  assert.equal(JSON.parse(saved.trim()).event.eventId, event.eventId, "unsent original event must survive shutdown");
});

