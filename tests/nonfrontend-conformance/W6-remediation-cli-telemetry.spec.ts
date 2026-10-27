import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { GatewayTelemetryBundle } from "../../src/cli/GatewayTelemetryBundle.js";
import { createTelemetryCollector } from "../../src/telemetry/collector.js";
import type { AnalyticsEvent } from "../../src/telemetry/types.js";

test("W6 CLI telemetry drains original observer and collector before cold retry of accepted event", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "cli-telemetry-"));
  let releaseObserver!: () => void;
  const observerGate = new Promise<void>(resolve => { releaseObserver = resolve; });
  let releaseResponse!: () => void;
  const responseGate = new Promise<void>(resolve => { releaseResponse = resolve; });
  let enteredRequest!: () => void;
  const requestEntered = new Promise<void>(resolve => { enteredRequest = resolve; });
  const received: Array<{ method: string | undefined; url: string | undefined; contentType: string | undefined; batch: AnalyticsEvent[] }> = [];
  const effects = new Set<string>();
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const batch = JSON.parse(Buffer.concat(chunks).toString()) as AnalyticsEvent[];
    received.push({ method: request.method, url: request.url, contentType: request.headers["content-type"], batch });
    for (const event of batch) effects.add(event.eventId);
    if (received.length === 1) {
      enteredRequest();
      await responseGate;
      response.writeHead(503);
    } else response.writeHead(204);
    response.end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const env = {
    ANALYTICS_ENABLED: "1",
    ANALYTICS_BASE_URL: `http://127.0.0.1:${address.port}`,
    ANALYTICS_FLUSH_INTERVAL_MS: "60000",
    ANALYTICS_TIMEOUT_MS: "10000",
    ANALYTICS_MAX_RETRIES: "3",
    ANALYTICS_QUEUE_FILE: join(root, "queue.jsonl"),
    COMMIT_HASH: "local-contract-revision",
    PILOTDECK_VERSION: "local-contract-version",
  };
  const createBundle = () => new GatewayTelemetryBundle({
    env, pilotHome: root, createCollector: input => createTelemetryCollector(input),
  });
  const first = createBundle();
  let restored: GatewayTelemetryBundle | undefined;
  let disposing: Promise<void> | undefined;
  const events: string[] = [];
  const registration = first.observers.register("original-observer", {
    async observe(observation) {
      events.push("observe");
      assert.equal(observation.type, "feature_loop_stage");
      await observerGate;
      events.push("observer-drained");
    },
    dispose() { events.push("observer-dispose"); },
  });
  try {
    first.client.trackFeatureLoopStage({
      module: "session", ownerModule: "session", executionKind: "user_session",
      phase: "cli-turn", loopStage: "loop_end", outcome: "success",
      sessionId: "original-private-cli-session",
      metadata: { marker: "original-cli-event", projectPath: root },
    });
    const flushing = first.client.flush();
    await requestEntered;
    assert.equal(registration.inFlight, 1);
    disposing = first.dispose();
    assert.equal(first.dispose(), disposing);
    let disposed = false;
    void disposing.then(() => { disposed = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(disposed, false);
    assert.equal(registration.active, false);
    assert.equal(first.observers.state, "draining");
    assert.throws(() => first.observers.register("late", { observe() {} }), /draining/);
    assert.deepEqual(events, ["observe"]);
    releaseObserver();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(events, ["observe", "observer-drained", "observer-dispose"]);
    assert.equal(disposed, false, "owned collector shutdown must wait original HTTP request");
    releaseResponse();
    await flushing;
    await disposing;
    assert.equal(disposed, true);
    assert.equal(first.observers.state, "disposed");
    assert.equal(received.length, 1, "shutdown shares original in-flight flush without a second send");
    const original = received[0].batch[0];
    assert.equal(received[0].batch.length, 1);
    assert.equal(original.schemaVersion, "analytics.v2");
    assert.equal(original.eventName, "feature_used");
    assert.ok(original.eventId);
    assert.ok(Number.isFinite(Date.parse(original.occurredAt)));
    assert.ok(original.installationId); assert.ok(original.instanceId);
    assert.ok(original.deploymentMode);
    assert.equal(original.commitHash, env.COMMIT_HASH);
    assert.equal(original.appVersion, env.PILOTDECK_VERSION);
    assert.equal(original.platform, process.platform);
    assert.notEqual(original.sessionId, "original-private-cli-session");
    assert.match(original.sessionId!, /^[0-9a-f]{24}$/);
    assert.deepEqual(original.properties, {
      module: "session", ownerModule: "session", executionKind: "user_session",
      phase: "cli-turn", loopStage: "loop_end", outcome: "success", marker: "original-cli-event",
    });
    const envelope = JSON.parse((await readFile(env.ANALYTICS_QUEUE_FILE, "utf8")).trim());
    assert.deepEqual(envelope, { event: original, attempts: 1 });
    assert.equal(first.client.snapshot().sendFailures, 1);
    assert.equal(first.client.snapshot().retries, 1);
    assert.equal(first.client.snapshot().queueDepth, 1);
    restored = createBundle();
    assert.equal(restored.client.snapshot().queueDepth, 1);
    await restored.client.flush();
    await restored.dispose();
    assert.equal(received.length, 2);
    for (const request of received) {
      assert.equal(request.method, "POST"); assert.equal(request.url, "/collect");
      assert.equal(request.contentType, "application/json");
      assert.deepEqual(request.batch, [original]);
    }
    assert.equal(effects.size, 1, "local receiver deduplicates original eventId after lost acceptance");
    assert.equal(restored.client.snapshot().sent, 1);
    assert.equal(restored.client.snapshot().queueDepth, 0);
    await assert.rejects(readFile(env.ANALYTICS_QUEUE_FILE), { code: "ENOENT" });
    assert.deepEqual(events, ["observe", "observer-drained", "observer-dispose"]);
  } finally {
    releaseObserver(); releaseResponse();
    await Promise.allSettled([disposing ?? first.dispose(), restored?.dispose()]);
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
