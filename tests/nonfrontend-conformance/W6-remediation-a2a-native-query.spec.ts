import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { RuntimeEntityStore, type EntitySourcePage } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";

test("W6 A2A native entity query preserves durable sequence and live identity with explicit retention loss", { timeout: 25000 }, async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-a2a-query-")));
  const store = new RuntimeEntityStore();
  const records: RuntimeRecord[] = [];
  let modelCalls = 0;
  const originalEmit = RuntimeEntityStore.prototype.emit;
  t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
    records.push(structuredClone(record));
    return originalEmit.call(this, record);
  });
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: fixture
      models: { test: {} }
`);
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, entityStore: store,
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
      modelCalls++;
      return new Response('data: {"choices":[{"delta":{"content":"A2A_QUERY_ORIGINAL_ANSWER"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } });
    } }),
  });
  const scope = await createA2AServerScope({ projectRoot: root, token: "w6-query", skills: [] });
  const server = await startA2AServer({ gateway: local.gateway, scope,
    prepare: (sessionKey, skills) => local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }),
    facts: { read: local.registry.readA2AServerTask.bind(local.registry), admit: local.registry.admitA2AServerTask.bind(local.registry),
      append: local.registry.appendA2AServerTaskEvent.bind(local.registry) },
  });
  let sequence = 0;
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const response = await fetch(server.endpoint, { method: "POST", headers: {
      authorization: "Bearer w6-query", "content-type": "application/json",
    }, body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params }), signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 200);
    const body = await response.json(); assert.equal(body.error, undefined); return body.result;
  };
  try {
    const { task } = await rpc("SendMessage", { message: { messageId: "original", role: "ROLE_USER",
      parts: [{ text: "A2A_QUERY_ORIGINAL_INPUT" }] } });
    assert.equal(task.status.state, "TASK_STATE_COMPLETED");
    assert.equal(modelCalls, 1);
    const business = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: task.id })).entries;
    const view = await local.registry.readA2AServerTask({ projectKey: root, sessionId: task.id, taskId: task.id });
    assert.ok(view);
    assert.ok(local.gateway.entitiesQuery);
    const query = local.gateway.entitiesQuery.bind(local.gateway);
    const before = records.length;
    const durableSelection = { projectId: root, sessionId: task.id, sourceId: "session.entry+session.turn", entityType: "session.entry", limit: 1 };
    const liveSelection = { projectId: root, sessionId: task.id, sourceId: "runtime-live", entityType: "session.commit", limit: 1 };
    const denied = (code: string) => (error: unknown) => {
      assert.equal((error as { code?: string }).code, code); return true;
    };
    let liveCursor: string | undefined;
    for (const selection of [durableSelection, liveSelection]) {
      const all: EntitySourcePage = await query({ ...selection, limit: 1000 });
      assert.ok(all.records.length > 1);
      if (selection === durableSelection) {
        assert.equal(all.durability, "durable"); assert.equal(all.completeness, "complete");
        assert.deepEqual(all.reasons, []);
      } else {
        assert.equal(all.durability, "memory"); assert.equal(all.completeness, "process_local");
        assert.ok(all.reasons.includes("memory_history_process_local"));
      }
      const first: EntitySourcePage = await query(selection);
      assert.equal(first.records.length, 1); assert.ok(first.nextCursor);
      if (selection === liveSelection) liveCursor = first.nextCursor;
      const pages: RuntimeRecord[] = [...first.records];
      let cursor: string | undefined = first.nextCursor;
      while (cursor) {
        assert.ok(pages.length <= all.records.length);
        const page: EntitySourcePage = await query({ ...selection, cursor });
        const repeated: EntitySourcePage = await query({ ...selection, cursor });
        assert.deepEqual(repeated.records, page.records);
        assert.equal(page.records.length, 1);
        pages.push(...page.records); cursor = page.nextCursor;
      }
      assert.deepEqual(pages, all.records);
      assert.equal(new Set(pages.map(record => record.eventId)).size, pages.length);
      for (const record of pages) {
        const change = record.data.entityChange as { entity: { id: string; owner: string; scope: string }; action: string; afterRevision?: number; receiptId?: string };
        assert.equal(change.entity.scope, "authorized-session");
        if (selection === durableSelection) {
          const original = business.find(entry => entry.sequence === record.producerSequence);
          assert.ok(original);
          assert.equal(record.timestamp, original.createdAt);
          assert.equal(change.entity.id, original.entryId);
          assert.equal(change.entity.owner, "session.transcript");
          assert.equal(change.action, original.type); assert.equal(change.afterRevision, original.sequence);
          assert.equal(change.receiptId, original.runtimeCommit?.receiptId);
        } else {
          const original = records.find(value => value.eventId === record.eventId);
          assert.ok(original);
          assert.equal(record.producerId, original.producerId); assert.equal(record.producerSequence, original.producerSequence);
          assert.equal(change.receiptId, (original.data.entityChange as { receiptId?: string }).receiptId);
        }
      }
      await assert.rejects(query({ ...selection, projectId: join(root, "foreign"), cursor: first.nextCursor }), denied("ENTITY_SCOPE_DENIED"));
      for (const change of [{ limit: 2 }, { sessionId: "foreign" }, { entityType: "other" },
        { sourceId: "runtime-trace" }, { cursor: "invalid" }]) {
        await assert.rejects(query({ ...selection, cursor: first.nextCursor, ...change }), denied("ENTITY_CURSOR_UNAVAILABLE"));
      }
    }
    assert.equal(records.length, before);
    assert.equal(modelCalls, 1);
    assert.deepEqual((await rpc("GetTask", { id: task.id, historyLength: 20 })), task);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: task.id })).entries, business);
    // Explicit test-only pressure evicts live records without changing durable task facts.
    const pressure = new RuntimeObservation({ projectId: root, sessionId: "fixture-retention-pressure" }, store);
    for (let index = 0; index < 1100; index++) pressure.record("lifecycle", "fixture.retention", { entityChange: {
      entity: { type: "fixture.retention", id: String(index), owner: "test-fixture", scope: "session" }, action: "pressure", phase: "confirmed",
    } });
    const afterPressure = records.length;
    const lost: EntitySourcePage = await query({ ...liveSelection, cursor: liveCursor });
    assert.equal(lost.completeness, "incomplete"); assert.deepEqual(lost.records, []);
    assert.ok(lost.reasons.includes("buffer_overflow")); assert.ok(lost.reasons.includes("memory_cursor_history_lost"));
    const retained: EntitySourcePage = await query({ ...durableSelection, limit: 1000 });
    assert.equal(retained.durability, "durable"); assert.equal(retained.completeness, "complete");
    assert.equal(records.length, afterPressure); assert.equal(modelCalls, 1);
    assert.deepEqual(await local.registry.readA2AServerTask({ projectKey: root, sessionId: task.id, taskId: task.id }), view);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: task.id })).entries, business);
  } finally {
    try { await server.dispose(); } finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
  }
});
