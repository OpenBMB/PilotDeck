import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { TelemetrySender } from "../../src/telemetry/sender.js";
import type { AnalyticsEvent } from "../../src/telemetry/types.js";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { Gateway, GatewayEvent } from "../../src/gateway/protocol/types.js";
import { LocalGatewayLifecycleBundle } from "../../src/cli/LocalGatewayLifecycleBundle.js";

test("W6 terminal final repeats are delivered once and preserve original error details", async () => {
  const terminal = { type: "error", code: "result_unknown", message: "original", details: { reason: "held" } } as GatewayEvent;
  const gateway = { describeServer: async () => ({}), async *submitTurn() { yield terminal; } } as unknown as Gateway;
  const server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "local" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token });
  try {
    await client.connect();
    const events = [];
    for await (const event of client.stream("submit_turn", {})) events.push(event);
    assert.deepEqual(events, [terminal]);
  } finally { client.close(); await server.close(); }
});

test("W6 telemetry shutdown shares completion and seals later enqueue/flush", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "sealed-telemetry-"));
  let sends = 0;
  const sender = new TelemetrySender({ enabled: true, baseUrl: "http://unused.invalid", flushIntervalMs: 60000,
    batchSize: 10, timeoutMs: 100, maxRetries: 2, maxQueueSize: 10, queueFilePath: join(root, "queue.jsonl") },
    { fetchImpl: (async () => { sends++; throw new Error("local failure"); }) as typeof fetch });
  const event = { eventId: "original" } as AnalyticsEvent;
  sender.enqueue(event);
  const first = sender.shutdown();
  assert.equal(sender.shutdown(), first);
  sender.enqueue({ eventId: "late" } as AnalyticsEvent);
  await first;
  sender.setEnabled(true);
  await sender.flush();
  assert.equal(sends, 1);
  assert.equal(sender.snapshot().queueDepth, 1);
  assert.equal(JSON.parse((await readFile(join(root, "queue.jsonl"), "utf8")).trim()).event.eventId, "original");
});

test("W6 startup rejection remains visible and retains dependent resources", async () => {
  const original = new Error("startup failed");
  const calls: string[] = [];
  const lifecycle = new LocalGatewayLifecycleBundle({
    gateway: { dispose: () => { calls.push("seal"); } }, drainStartup: async () => { throw original; },
    subagentManager: { dispose: async () => { calls.push("manager"); } },
    subagentProviders: { dispose: async () => {} },
    registry: { disposeProjectRuntimes: async () => { calls.push("projects"); }, disposeSessionMcpRuntimes: async () => {} },
    telemetry: { dispose: async () => {} }, stopConfigWatching() {}, stopExtensionWatching() {}, warn() {},
  });
  const first = lifecycle.dispose();
  assert.equal(lifecycle.dispose(), first);
  await assert.rejects(first, error => error === original);
  assert.deepEqual(calls, ["seal"]);
});
