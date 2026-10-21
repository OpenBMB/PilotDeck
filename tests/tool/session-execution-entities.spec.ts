import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { WebSocketServer } from "ws";
import { SessionExecutionTracking } from "../../src/sandbox/SessionExecutionTracking.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { experimentalEntities } from "../../packages/sdk/src/entities.js";
import { experimentalExecutionEntities } from "../../packages/sdk/src/execution-entities.js";

const binding: TrustedSessionBinding = {
  sessionKey: "session-a", sandboxKey: "sandbox-a", generation: 1,
  storage: { workspace: "/unused", home: "/unused", temp: "/unused" }, policy: { network: "deny" },
};

test("real local filesystem provider lifecycle is queryable through SDK and WebSocket", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "entity-pilot-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const world = createNodeExecutionWorldBundle({ backgroundTaskStateDir: join(root, "tasks") });
  t.after(() => world.dispose());
  let disposals = 0;
  const provider: SessionExecutionProvider = {
    id: "local-test", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(input) {
      return { sandboxKey: input.sandboxKey, generation: input.generation, guestCwd: "/workspace", world,
        async stop() {}, async dispose() { disposals++; await world.dispose(); } };
    },
    async dispose() { await world.dispose(); },
  };
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore(), { projectId: "project" });
  const handle = await tracking.wrap(provider).createSession(binding);
  await handle.world.fs.writeText(join(root, "hello.txt"), "hello");
  assert.equal(await readFile(join(root, "hello.txt"), "utf8"), "hello");
  await handle.stop("test complete");
  await Promise.all([handle.dispose(), handle.dispose()]);
  assert.equal(disposals, 1);
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  server.on("connection", (socket) => {
    new GatewayWsConnection({
      onMessage: (handler) => socket.on("message", (data) => handler(data.toString())),
      onClose: (handler) => socket.on("close", handler),
      sendText: (message) => socket.send(message), close: (code, reason) => socket.close(code, reason),
    }, { token: "pilot", serverVersion: "test", gateway: {
      async describeServer() { return { capabilities: ["execution_entities_query", "entities_query", "entities_query_v2"] }; },
      async entitiesQuery(input: { sessionId: string }) { return tracking.store.query(input); },
      async entitiesQueryV2(input: { sessionId: string; projectId?: string }) { return tracking.store.query(input); },
      async executionEntitiesQuery(input: { sessionKey: string }) { return tracking.query(input.sessionKey); },
    } as unknown as Gateway });
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const transport = new GatewayTransport({ url: `ws://127.0.0.1:${address.port}`, token: "pilot" });
  t.after(() => transport.close());
  try {
    const unified = await experimentalEntities(transport).query({ projectId: "project", sessionId: binding.sessionKey, entityType: "session.execution" });
    assert.equal(unified.records.length, 6);
    assert.equal(unified.records[0]!.data.entityChange.entity.owner, "session-execution-provider");
    const history = await experimentalExecutionEntities(transport).query(binding.sessionKey);
    assert.deepEqual(history.records.map((record) => record.phase), ["started", "confirmed", "started", "confirmed", "started", "confirmed"]);
    assert.equal(new Set(history.records.map((record) => record.entityId)).size, 1);
    assert.equal(new Set(history.records.map((record) => record.operationId)).size, 3);
    assert.equal(history.durability, "memory");
    assert.equal((await experimentalExecutionEntities(transport).query("other")).records.length, 0);
    history.records[0]!.phase = "result_unknown";
    assert.equal(tracking.query(binding.sessionKey).records[0]!.phase, "started");
  } finally { transport.close(); }
});

test("unknown provider outcome preserves the original error and marks bounded history gaps", async () => {
  const error = new Error("worker lost after effect");
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore(1));
  const provider: SessionExecutionProvider = {
    id: "failing", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession() { throw error; }, async dispose() {},
  };
  await assert.rejects(tracking.wrap(provider).createSession(binding), (actual) => actual === error);
  const history = tracking.query(binding.sessionKey);
  assert.equal(history.completeness, "incomplete");
  assert.ok(history.reasons.includes("buffer_overflow"));
  assert.equal(history.records[0]!.phase, "result_unknown");
});

test("old SDK server capabilities fail before sending a query", async () => {
  const api = experimentalExecutionEntities({ async connect() { return { capabilities: [] } as never; },
    async request() { assert.fail("must negotiate capability first"); } });
  await assert.rejects(api.query("session-a"), /unsupported/);
});

test("release waits for in-flight creation and shared disposal", async () => {
  const { SessionExecutionLease } = await import("../../src/sandbox/SessionExecutionLease.js");
  let finishCreate!: () => void;
  let finishDispose!: () => void;
  const creation = new Promise<void>((resolve) => { finishCreate = resolve; });
  const disposal = new Promise<void>((resolve) => { finishDispose = resolve; });
  let disposals = 0;
  const lease = new SessionExecutionLease({
    id: "delayed", contractVersion: 1, async probe() { return { ready: true, providerId: "delayed" }; },
    async createSession() {
      await creation;
      return { sandboxKey: binding.sandboxKey, generation: 1, guestCwd: "/workspace",
        world: {} as never, async stop() {}, async dispose() { disposals++; await disposal; } };
    }, async dispose() {},
  }, binding);
  const acquired = assert.rejects(lease.acquire(), /closed/);
  const released = lease.release();
  assert.equal(lease.release(), released);
  let done = false;
  void released.then(() => { done = true; });
  finishCreate();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(done, false);
  assert.equal(disposals, 1);
  finishDispose();
  await Promise.all([acquired, released]);
  assert.equal(done, true);
});

test("unified store accepts different domains, deduplicates and detects gaps", async () => {
  const { RuntimeEntityStore } = await import("../../src/agent/runtime/observation/EntityTracking.js");
  const { RuntimeObservation } = await import("../../src/agent/runtime/observation/RuntimeObservation.js");
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ sessionId: "s", operationId: "op" }, store);
  observation.record("mutation", "entity.changed", { entityChange: {
    entity: { type: "context.message", id: "message-1", owner: "context", scope: "s" },
    action: "append", phase: "confirmed", beforeRevision: 0, afterRevision: 1,
  } });
  observation.record("lifecycle", "entity.changed", { entityChange: {
    entity: { type: "permission.request", id: "permission-1", owner: "permission", scope: "s" },
    action: "decide", phase: "confirmed",
  } });
  const history = store.query({ sessionId: "s" });
  assert.equal(history.records.length, 2);
  store.emit(history.records[0]!);
  assert.equal(store.query({ sessionId: "s" }).records.length, 2);
  assert.equal(store.query({ sessionId: "s", entityType: "permission.request" }).records.length, 1);
  const receiver = new RuntimeEntityStore();
  receiver.emit(history.records[1]!);
  assert.ok(receiver.query({ sessionId: "s" }).reasons.includes("sequence_gap"));
  receiver.emit(history.records[0]!);
  assert.equal(receiver.query({ sessionId: "s" }).completeness, "process_local");
  const broken = new RuntimeObservation({}, { emit() { throw new Error("sink failed"); } });
  assert.doesNotThrow(() => broken.record("diagnostic", "test"));
  assert.equal(broken.droppedRecords, 1);
});

test("entity envelopes reuse JSONL trace storage without a separate file format", async (t) => {
  const { RuntimeEntityStore } = await import("../../src/agent/runtime/observation/EntityTracking.js");
  const { RuntimeObservation } = await import("../../src/agent/runtime/observation/RuntimeObservation.js");
  const { JsonlRuntimeTraceSink } = await import("../../src/agent/runtime/observation/TraceStore.js");
  const root = await mkdtemp(join(tmpdir(), "entity-trace-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "s", turnId: "t" });
  const store = new RuntimeEntityStore(10, sink);
  new RuntimeObservation({ sessionId: "s", turnId: "t" }, store).record("mutation", "entity.changed", {
    entityChange: { entity: { type: "custom.resource", id: "r", owner: "custom", scope: "s" }, action: "update", phase: "confirmed" },
  });
  await store.flush();
  const stored = JSON.parse((await readFile(sink.path, "utf8")).trim());
  assert.deepEqual(stored.record, store.query({ sessionId: "s" }).records[0]);
  const failing = new RuntimeEntityStore(10, { emit() { throw new Error("disk failed"); } });
  failing.emit(stored.record);
  assert.ok(failing.query({ sessionId: "s" }).reasons.includes("downstream_failed"));
});
