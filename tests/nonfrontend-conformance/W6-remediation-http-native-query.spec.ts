import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { stringify } from "yaml";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { RuntimeEntityStore, type EntitySourcePage } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

test("W6 HTTP native entity query preserves original pages and reports scope refusal and retention loss", { timeout: 25000 }, async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-http-query-")));
  const store = new RuntimeEntityStore();
  const records: RuntimeRecord[] = [];
  const calls: string[] = [];
  const originalEmit = RuntimeEntityStore.prototype.emit;
  t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
    records.push(structuredClone(record));
    return originalEmit.call(this, record);
  });
  const server = createServer(async (req, res) => {
    try {
      assert.equal(req.url, "/model");
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") {
        res.end(JSON.stringify({ protocolVersion: "2.0", implementationId: "model",
          contract: "pilotdeck.model/v1", transport: "module-http-v2", methods: ["prepare", "stream"] }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const operation = body.payload.operation as string;
      assert.ok(operation === "prepare" || operation === "stream");
      calls.push(operation);
      const payload = operation === "prepare"
        ? { prepared: { request: body.payload.request, provider: "remote", model: "m" } }
        : { events: [{ type: "request_started", provider: "remote", model: "m" },
          { type: "message_start", role: "assistant" }, { type: "text_delta", text: "HTTP_QUERY_ORIGINAL_ANSWER" },
          { type: "message_end", finishReason: "stop" }] };
      res.end(JSON.stringify({ kind: "response", messageId: `response-${body.messageId}`,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
    } catch (error) { res.destroy(error as Error); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await writeFile(join(root, "pilotdeck.yaml"), stringify({ schemaVersion: 1, agent: { model: "remote/m" },
    router: { enabled: false }, telemetry: { enabled: false }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { remote: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { m: {} } } } },
    modules: { modelProvider: { enabled: true, implementationId: "model", contract: "pilotdeck.model/v1",
      transport: "module-http-v2", endpoint: `http://127.0.0.1:${address.port}`, manifestPath: "/model", callPath: "/model",
      methods: ["prepare", "stream"] }, skills: { enabled: false }, knowledge: { enabled: false } },
  }));
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, entityStore: store,
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }) });
  try {
    const events: GatewayEvent[] = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "original", projectKey: root,
      runId: "http-query-run", channelKey: "test", message: "HTTP_QUERY_ORIGINAL_INPUT" })) events.push(event);
    assert.equal(events.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
    assert.ok(JSON.stringify(events).includes("HTTP_QUERY_ORIGINAL_ANSWER"));
    assert.deepEqual(calls, ["prepare", "stream"]);
    assert.ok(local.gateway.entitiesQuery);
    const query = local.gateway.entitiesQuery.bind(local.gateway);
    const selection = { projectId: root, sessionId: "original", sourceId: "runtime-live", entityType: "session.commit", limit: 1 };
    const before = records.length;
    const business = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "original" })).entries;
    assert.equal(business.filter(entry => entry.type === "accepted_input").length, 1);
    assert.equal(business.filter(entry => entry.type === "turn_result").length, 1);
    const all: EntitySourcePage = await query({ ...selection, limit: 100 });
    assert.ok(all.records.length > 1);
    assert.equal(all.durability, "memory");
    assert.equal(all.completeness, "process_local");
    assert.ok(all.reasons.includes("memory_history_process_local"));
    const first: EntitySourcePage = await query(selection);
    assert.equal(first.records.length, 1);
    assert.ok(first.nextCursor);
    const pages: RuntimeRecord[] = [...first.records];
    let cursor: string | undefined = first.nextCursor;
    while (cursor) {
      assert.ok(pages.length <= all.records.length);
      const page: EntitySourcePage = await query({ ...selection, cursor });
      const repeated: EntitySourcePage = await query({ ...selection, cursor });
      assert.deepEqual(repeated.records, page.records);
      assert.equal(page.records.length, 1);
      pages.push(...page.records);
      cursor = page.nextCursor;
    }
    assert.deepEqual(pages, all.records);
    assert.equal(new Set(pages.map(record => record.eventId)).size, pages.length);
    for (const record of pages) {
      const original = records.find(value => value.eventId === record.eventId);
      assert.ok(original);
      assert.equal(record.producerId, original.producerId);
      assert.equal(record.producerSequence, original.producerSequence);
      assert.equal(record.timestamp, original.timestamp);
      assert.equal(record.correlation.operationId, original.correlation.operationId);
      assert.equal(record.correlation.sessionId, original.correlation.sessionId);
      const actualChange = record.data.entityChange as { entity: { id: string; owner: string; scope: string }; receiptId?: string };
      const originalChange = original.data.entityChange as typeof actualChange;
      assert.equal(actualChange.entity.id, originalChange.entity.id);
      assert.equal(actualChange.entity.owner, originalChange.entity.owner);
      assert.equal(actualChange.receiptId, originalChange.receiptId);
      assert.equal(actualChange.entity.scope, "authorized-session");
      assert.equal(record.correlation.projectId, undefined);
      assert.equal(record.data.receipt, undefined);
    }
    const denied = (code: string) => (error: unknown) => {
      assert.equal((error as { code?: string }).code, code);
      return true;
    };
    await assert.rejects(query({ ...selection, projectId: join(root, "foreign"), cursor: first.nextCursor }), denied("ENTITY_SCOPE_DENIED"));
    for (const change of [{ limit: 2 }, { sessionId: "foreign-session" }, { entityType: "module.http" },
      { sourceId: "runtime-trace" }, { cursor: "invalid" }]) {
      await assert.rejects(query({ ...selection, cursor: first.nextCursor, ...change }), denied("ENTITY_CURSOR_UNAVAILABLE"));
    }
    assert.equal(records.length, before);
    assert.deepEqual(calls, ["prepare", "stream"]);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "original" })).entries, business);
    // Pressure belongs to a test-only producer in a separate session on the original store.
    const pressure = new RuntimeObservation({ projectId: root, sessionId: "fixture-retention-pressure" }, store);
    for (let index = 0; index < 1100; index++) pressure.record("lifecycle", "fixture.retention", { entityChange: {
      entity: { type: "fixture.retention", id: String(index), owner: "test-fixture", scope: "session" },
      action: "pressure", phase: "confirmed",
    } });
    const afterPressure = records.length;
    const lost: EntitySourcePage = await query({ ...selection, cursor: first.nextCursor });
    assert.equal(lost.completeness, "incomplete");
    assert.ok(lost.reasons.includes("memory_cursor_history_lost"));
    assert.ok(lost.reasons.includes("buffer_overflow"));
    assert.deepEqual(lost.records, []);
    assert.equal(records.length, afterPressure);
    assert.deepEqual(calls, ["prepare", "stream"]);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "original" })).entries, business);
  } finally {
    try { await local.dispose(); } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    }
  }
});
