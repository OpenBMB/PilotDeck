import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeEntityStore, type EntitySourceScope } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import type { SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";
import { once } from "node:events";
import { WebSocketServer } from "ws";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { experimentalEntities } from "../../packages/sdk/src/index.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import { createModelStatsEntitySource } from "../../src/router/stats/ModelStatsEntitySource.js";

function emit(store: RuntimeEntityStore, scope: EntitySourceScope, count = 1) {
  const observation = new RuntimeObservation(scope, store);
  for (let index = 0; index < count; index++) observation.record("lifecycle", "entity.lifecycle", {
    token: "secret-token", path: "/Users/private/file", error: "raw private error",
    entityChange: { entity: { type: "session.execution", id: `entity-${index}`, owner: "execution", scope: JSON.stringify(scope) },
      action: "create", phase: "confirmed" },
  });
}

test("shared store scopes conflicts and eviction to the affected project/session", () => {
  const store = new RuntimeEntityStore(3);
  emit(store, { projectId: "a", sessionId: "same" });
  emit(store, { projectId: "b", sessionId: "same" });
  const original = store.query({ projectId: "b", sessionId: "same" }).records[0];
  store.emit({ ...original, name: "conflicting" });
  assert.deepEqual(store.query({ projectId: "a", sessionId: "same" }).reasons, []);
  assert.deepEqual(store.query({ projectId: "b", sessionId: "same" }).reasons, ["record_conflict"]);
  assert.deepEqual(store.query({ sessionId: "same" }).records, []);
  assert.deepEqual(store.query({ sessionId: "same" }).reasons, ["project_ambiguous"]);
  emit(store, { projectId: "c", sessionId: "other" }, 2);
  assert.ok(store.query({ projectId: "a", sessionId: "same" }).reasons.includes("buffer_overflow"));
  assert.deepEqual(store.query({ projectId: "c", sessionId: "other" }).reasons, []);
  const collision = new RuntimeEntityStore();
  const base = store.query({ projectId: "b", sessionId: "same" }).records[0];
  collision.emit(base);
  collision.emit({ ...base, correlation: { ...base.correlation, projectId: "d" } });
  assert.deepEqual(collision.query({ projectId: "b", sessionId: "same" }).reasons, []);
  assert.deepEqual(collision.query({ projectId: "d", sessionId: "same" }).reasons, []);
});

test("authorized source pages retain scope bindings and hide raw domain data", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-query-source-"));
  const scope = { projectId: root, sessionId: "same" };
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "same" });
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  await storage.restore();
  for (const turn of ["one", "two", "three"]) await storage.events.append("same", turn,
    { type: "accepted_input", messages: [{ role: "user", content: [{ type: "text", text: "private message" }] }] });
  const live = new RuntimeEntityStore();
  emit(live, scope, 3);
  const stats = new TokenStatsCollector({ enabled: true, filePath: join(root, "stats.json") });
  t.after(() => stats.dispose());
  stats.observe({ sessionId: "same", projectPath: root, invocationId: "invocation", attemptId: "attempt",
    provider: "fixture", model: "fixture", scenarioType: "explicit", resolvedFrom: "explicit", status: "completed",
    usage: {}, usageSource: "unknown", costSource: "unknown", startedAt: new Date().toISOString(), endedAt: new Date().toISOString() });
  let authorizations = 0;
  const query = createEntityQuery({ authorize: async input => {
    authorizations++;
    if (input.projectId !== root) throw new Error("scope denied");
    return scope;
  }, resolve: async bound => [createSessionEntitySource({ scope: bound, reader: storage.events, durability: "durable" }),
    live.source(bound), createModelStatsEntitySource({ scope: bound, projectRoot: root, collector: stats })] });
  await assert.rejects(query({ sessionId: "same" }), /requires projectId/);
  const listing = await query({ projectId: root, sessionId: "same" });
  assert.equal(listing.completeness, "unavailable");
  assert.deepEqual(listing.reasons, ["entity_source_required"]);
  assert.equal(listing.sources.length, 3);
  const input = { projectId: root, sessionId: "same", entityType: "session.entry", limit: 1 };
  const first = await query(input);
  assert.ok(first.nextCursor);
  const next = { ...input, cursor: first.nextCursor };
  const second = await query(next);
  await storage.events.append("same", "four", { type: "session_metadata", metadata: { title: "private title" } });
  const replayed = await query(next);
  assert.deepEqual({ ...replayed, nextCursor: undefined }, { ...second, nextCursor: undefined });
  assert.deepEqual((await query({ ...input, cursor: replayed.nextCursor })).records,
    (await query({ ...input, cursor: second.nextCursor })).records);
  assert.equal(second.records[0].producerSequence, 2);
  assert.doesNotMatch(JSON.stringify(first), new RegExp(root));
  assert.doesNotMatch(JSON.stringify(first), /private message|private title/);
  await assert.rejects(query({ ...next, limit: 2 }), /cursor/);
  await assert.rejects(query({ ...next, projectId: "foreign" }), /scope denied/);
  const execution = await query({ projectId: root, sessionId: "same", entityType: "session.execution", limit: 1 });
  assert.equal(execution.durability, "memory");
  assert.ok(execution.reasons.includes("memory_history_process_local"));
  assert.doesNotMatch(JSON.stringify(execution), /secret-token|\/Users\/private|raw private error/);
  const model = await query({ projectId: root, sessionId: "same", entityType: "model.attempt", sourceId: "model.attempt" });
  assert.equal(model.records.length, 1);
  assert.equal(model.completeness, "incomplete");
  assert.ok(model.reasons.includes("model_stats_not_invocation_history"));
  assert.doesNotMatch(JSON.stringify(model), new RegExp(root));
  assert.equal(authorizations, 10);
  const restarted = createEntityQuery({ authorize: async () => scope,
    resolve: async bound => [createSessionEntitySource({ scope: bound, reader: storage.events, durability: "durable" })] });
  await assert.rejects(restarted(next), { code: "ENTITY_CURSOR_UNAVAILABLE" });
  assert.doesNotMatch(Buffer.from(first.nextCursor!, "base64url").toString("utf8"), new RegExp(root));
  const empty = createEntityQuery({ authorize: async () => scope, resolve: async () => [] });
  assert.equal((await empty(input)).completeness, "unavailable");
});

test("Gateway native entity reads do not acquire a writer or mutate the original transcript", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-query-gateway-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n");
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" } });
  const storage = local.registry.createPersistentSessionStorage(root, "same");
  t.after(async () => { await storage.dispose(); await local.dispose(); await rm(root, { recursive: true, force: true }); });
  await storage.restore();
  await storage.events.append("same", "turn", { type: "accepted_input", messages: [] });
  const before = await storage.events.read();
  const page = await local.gateway.entitiesQuery!({ projectId: root, sessionId: "same", entityType: "session.entry" });
  assert.equal(page.completeness, "complete");
  assert.equal(page.records.length, 1);
  assert.deepEqual(await storage.events.read(), before);
  await assert.rejects(local.gateway.entitiesQuery!({ sessionId: "same" }), /requires projectId/);
  const foreign = join(root, "foreign");
  await mkdir(foreign);
  await assert.rejects(local.gateway.entitiesQuery!({ projectId: foreign, sessionId: "same" }),
    { code: "ENTITY_SCOPE_DENIED" });
  const missing = await local.gateway.entitiesQuery!({ projectId: root, sessionId: "missing", entityType: "session.entry" });
  assert.notEqual(missing.completeness, "complete");
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  server.on("connection", socket => new GatewayWsConnection({
    onMessage: handler => socket.on("message", data => handler(data.toString())),
    onClose: handler => socket.on("close", handler), sendText: message => socket.send(message),
    close: (code, reason) => socket.close(code, reason),
  }, { token: "test", serverVersion: "test", gateway: local.gateway }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const transport = new GatewayTransport({ url: `ws://127.0.0.1:${address.port}`, token: "test" });
  try {
    const api = experimentalEntities(transport);
    const remote = await api.query({ projectId: root, sessionId: "same", entityType: "session.entry", limit: 1 });
    assert.deepEqual(remote.records, JSON.parse(JSON.stringify(page.records)));
    assert.equal(remote.durability, "durable");
    await assert.rejects(api.query({ projectId: root, sessionId: "missing", entityType: "session.entry", cursor: "bad" }), /cursor/);
  } finally { transport.close(); await new Promise<void>(done => server.close(() => done())); }
});

test("SDK refuses unversioned capability before sending and rejects unknown response enums", async () => {
  const old = experimentalEntities({ async connect() { return { capabilities: ["entities_query"] } as never; },
    async request() { assert.fail("must not send an unnegotiated query"); } });
  await assert.rejects(old.query({ projectId: "p", sessionId: "s" }), { code: "CAPABILITY_UNAVAILABLE" });
  const invalid = experimentalEntities({ async connect() { return { capabilities: ["entities_query_v2"] } as never; },
    async request() { return { schemaVersion: 1, durability: "memory", completeness: "unknown", reasons: [], records: [] }; } });
  await assert.rejects(invalid.query({ projectId: "p", sessionId: "s" }), /Invalid entity query response/);
});

test("one Gateway binds same-session execution records to their original project generation", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-query-projects-"));
  const projects = [join(root, "a"), join(root, "b")];
  const config = "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n";
  await writeFile(join(root, "pilotdeck.yaml"), config);
  for (const project of projects) { await mkdir(project); await writeFile(join(project, "pilotdeck.yaml"), config); }
  let creates = 0;
  let disposals = 0;
  const provider: SessionExecutionProvider = { id: "fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: "fixture" }; }, async dispose() {},
    async createSession(binding) { creates++; return { sandboxKey: binding.sandboxKey, generation: binding.generation,
      guestCwd: "/workspace", world: {} as never, async stop() {}, async dispose() { disposals++; } }; },
  };
  const local = createLocalGateway({ projectRoot: projects[0], pilotHome: root,
    sessionExecutionProvider: provider, sessionExecutionStorageRoot: join(root, "execution"),
    entityQueryAuthorizer: async input => {
      if (!projects.includes(input.projectId!)) throw new Error("denied");
      return { projectId: input.projectId!, sessionId: input.sessionId };
    },
  });
  t.after(async () => { await local.dispose(); await rm(root, { recursive: true, force: true }); });
  const leases = [];
  for (const project of projects) {
    const runtime = local.registry.resolve(project);
    leases.push(await runtime.createSessionExecution!({ sessionKey: "same", generation: 1 }));
  }
  for (const lease of leases) { await lease.handle.stop("done"); await lease.release(); }
  assert.equal(creates, 2);
  assert.equal(disposals, 2);
  for (const projectId of projects) {
    const page = await local.gateway.entitiesQuery!({ projectId, sessionId: "same", entityType: "session.execution" });
    assert.equal(page.records.length, 6);
    assert.equal(new Set(page.records.map(record => (record.data.entityChange as { entity: { id: string } }).entity.id)).size, 1);
    assert.equal(page.completeness, "process_local");
  }
});
