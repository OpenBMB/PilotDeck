import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import test from "node:test";
import { TelemetryObserverRegistry, type TelemetryObserver } from "../../src/telemetry/TelemetryObserverRegistry.js";
import { createTelemetryCollector } from "../../src/telemetry/collector.js";
import type { AnalyticsEvent, TelemetryClient } from "../../src/telemetry/types.js";

test("W6 telemetry invalid observer replacement preserves original generation and routed drain", async () => {
  const registry = new TelemetryObserverRegistry();
  const invalid = {} as TelemetryObserver;
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  assert.throws(() => registry.register("empty", invalid), /TelemetryObserver requires observe/);
  assert.equal(registry.size, 0);
  assert.throws(() => registry.replace("missing", { observe() {} }), /not registered/);
  const original = registry.register("selected", {
    async observe() { calls.push("old:observe"); await gate; calls.push("old:drained"); },
    dispose() { calls.push("old:dispose"); },
  });
  try {
    assert.equal(original.generation, 1);
    assert.throws(() => registry.register(" selected ", { observe() {} }), /already registered/);
    assert.throws(() => registry.replace("selected", invalid), /TelemetryObserver requires observe/);
    assert.equal(registry.size, 1); assert.equal(original.active, true);
    const observation = { type: "track" as const, eventName: "feature_used" as const, properties: {}, context: {} };
    registry.observe(observation);
    assert.equal(original.inFlight, 1);
    const replacement = registry.replace("selected", {
      observe() { calls.push("new:observe"); },
      dispose() { calls.push("new:dispose"); },
    });
    assert.equal(replacement.registration.generation, 2);
    assert.equal(original.active, false); assert.equal(original.state, "draining");
    assert.equal(registry.size, 1);
    registry.observe(observation);
    assert.deepEqual(calls, ["old:observe", "new:observe"]);
    const closing = registry.dispose(); assert.equal(registry.dispose(), closing);
    let closed = false; void closing.then(() => { closed = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    assert.throws(() => registry.replace("selected", { observe() {} }), /draining/);
    registry.observe(observation);
    assert.equal(calls.filter(call => call.endsWith(":observe")).length, 2);
    release(); await replacement.previousDisposed; await closing;
    assert.equal(original.state, "disposed"); assert.equal(original.inFlight, 0);
    assert.equal(replacement.registration.state, "disposed");
    assert.equal(registry.state, "disposed"); assert.equal(registry.size, 0);
    assert.equal(calls.filter(call => call === "old:dispose").length, 1);
    assert.equal(calls.filter(call => call === "new:dispose").length, 1);
    assert.ok(calls.indexOf("old:drained") < calls.indexOf("old:dispose"));
  } finally {
    release(); await registry.dispose();
  }
});

test("W6 telemetry actual HTTP timeout retains original event behind detached counters and config", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "telemetry-boundary-"));
  const received: AnalyticsEvent[][] = [];
  const effects = new Set<string>();
  let entered!: () => void;
  const requestEntered = new Promise<void>(resolve => { entered = resolve; });
  let disconnected!: () => void;
  const requestDisconnected = new Promise<void>(resolve => { disconnected = resolve; });
  const server = createServer(async (request, response) => {
    assert.equal(request.method, "POST"); assert.equal(request.url, "/collect");
    assert.equal(request.headers["content-type"], "application/json");
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const batch = JSON.parse(Buffer.concat(chunks).toString()) as AnalyticsEvent[];
    received.push(batch); for (const event of batch) effects.add(event.eventId);
    if (received.length === 1) {
      response.on("close", disconnected);
      entered();
      return;
    }
    response.writeHead(204); response.end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const env = {
    ANALYTICS_ENABLED: "1", ANALYTICS_BASE_URL: `http://127.0.0.1:${address.port}`,
    ANALYTICS_TIMEOUT_MS: "750", ANALYTICS_FLUSH_INTERVAL_MS: "60000",
    ANALYTICS_QUEUE_FILE: join(root, "queue.jsonl"),
  };
  const first = createTelemetryCollector({ env, pilotHome: root });
  let restored: TelemetryClient | undefined;
  let closing: Promise<void> | undefined;
  try {
    const originalConfig = first.getConfig();
    const detachedConfig = first.getConfig();
    detachedConfig.baseUrl = "http://127.0.0.1:1";
    detachedConfig.enabled = false; detachedConfig.queueFilePath = join(root, "tampered.jsonl");
    assert.deepEqual(first.getConfig(), originalConfig);
    first.trackFeatureLoopStage({ module: "session", loopStage: "loop_end", metadata: { marker: "original-timeout" } });
    const flushing = first.flush();
    await requestEntered;
    const original = received[0][0]; assert.equal(received[0].length, 1);
    assert.equal(original.schemaVersion, "analytics.v2"); assert.ok(original.eventId);
    assert.equal(original.properties.marker, "original-timeout");
    const admitted = first.snapshot(); assert.equal(admitted.queued, 1);
    assert.equal(admitted.sent, 0); assert.equal(admitted.queueDepth, 0);
    const detached = first.snapshot(); detached.sent = 99; detached.queued = 0; detached.queueDepth = 99;
    assert.deepEqual(first.snapshot(), admitted);
    closing = first.shutdown(); assert.equal(first.shutdown(), closing);
    first.trackFeatureLoopStage({ module: "session", loopStage: "loop_start" });
    await flushing; await closing; await requestDisconnected;
    assert.equal(received.length, 1);
    assert.deepEqual(JSON.parse((await readFile(env.ANALYTICS_QUEUE_FILE, "utf8")).trim()), { event: original, attempts: 1 });
    const failed = first.snapshot();
    assert.equal(failed.queued, 1); assert.equal(failed.sendFailures, 1);
    assert.equal(failed.retries, 1); assert.equal(failed.queueDepth, 1); assert.equal(failed.sent, 0);
    restored = createTelemetryCollector({ env, pilotHome: root });
    assert.equal(restored.snapshot().queueDepth, 1);
    await restored.flush(); await restored.shutdown();
    assert.deepEqual(received, [[original], [original]]); assert.equal(effects.size, 1);
    assert.equal(restored.snapshot().sent, 1); assert.equal(restored.snapshot().queueDepth, 0);
    await assert.rejects(readFile(env.ANALYTICS_QUEUE_FILE), { code: "ENOENT" });
    await assert.rejects(readFile(detachedConfig.queueFilePath), { code: "ENOENT" });
    assert.deepEqual(first.snapshot(), failed);
  } finally {
    await Promise.allSettled([closing ?? first.shutdown(), restored?.shutdown()]);
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
