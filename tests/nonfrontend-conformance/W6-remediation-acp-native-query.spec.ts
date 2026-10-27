import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { runAcpCli } from "../../src/cli/pilotdeck-acp.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { RuntimeEntityStore, type EntitySourcePage } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("W6 ACP native entity query preserves pages and refuses foreign cursors with explicit retention loss", { timeout: 20000 }, async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-acp-query-")));
  const input = new PassThrough(), output = new PassThrough();
  const messages: Array<Record<string, unknown>> = [];
  const records: RuntimeRecord[] = [];
  let fragment = "", calls = 0;
  let local: ReturnType<typeof createLocalGateway> | undefined;
  let shared: RuntimeEntityStore | undefined;
  let changed = deferred();
  const originalEmit = RuntimeEntityStore.prototype.emit;
  t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
    records.push(structuredClone(record));
    originalEmit.call(this, record);
  });
  output.on("data", chunk => {
    fragment += String(chunk);
    while (fragment.includes("\n")) {
      const index = fragment.indexOf("\n");
      messages.push(JSON.parse(fragment.slice(0, index)) as Record<string, unknown>);
      fragment = fragment.slice(index + 1);
      changed.resolve(); changed = deferred();
    }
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
  const running = runAcpCli({ cwd: root, input, output, signals: new EventEmitter(),
    createRoot(options) {
      shared = options.entityStore;
      local = createLocalGateway({ ...options, pilotHome: root, env: { PILOT_HOME: root },
        sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
        __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
          calls++;
          return new Response('data: {"choices":[{"delta":{"content":"query answer"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
            { headers: { "content-type": "text/event-stream" } });
        } }),
      });
      return local;
    },
  });
  void running.catch(() => {});
  async function request(id: number, method: string, params: unknown) {
    input.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    for (;;) {
      const response = messages.find(message => message.id === id);
      if (response) { assert.equal(response.error, undefined); return response.result; }
      await Promise.race([changed.promise, running.then(() => { throw new Error("CLI stopped before response"); })]);
    }
  }
  try {
    await request(1, "initialize", { protocolVersion: 1 });
    const { sessionId } = await request(2, "session/new", { cwd: root, mcpServers: [] }) as { sessionId: string };
    assert.deepEqual(await request(3, "session/prompt", { sessionId, prompt: [{ type: "text", text: "query input" }] }),
      { stopReason: "end_turn" });
    assert.ok(local && shared);
    const query = local.gateway.entitiesQuery!.bind(local.gateway);
    const selection = { projectId: root, sessionId, sourceId: "runtime-live", entityType: "session.commit", limit: 1 };
    const before = records.length;
    const business = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries;
    const all: EntitySourcePage = await query({ ...selection, limit: 100 });
    assert.ok(all.records.length > 1);
    assert.equal(all.durability, "memory");
    assert.equal(all.completeness, "process_local");
    assert.ok(all.reasons.includes("memory_history_process_local"));
    const first: EntitySourcePage = await query(selection);
    assert.equal(first.records.length, 1); assert.ok(first.nextCursor);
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
      const original = records.find(value => value.eventId === record.eventId);
      assert.ok(original);
      assert.equal(record.producerId, original.producerId);
      assert.equal(record.producerSequence, original.producerSequence);
    }
    const denied = (code: string) => (error: unknown) => {
      assert.equal((error as { code?: string }).code, code); return true;
    };
    await assert.rejects(query({ ...selection, projectId: join(root, "foreign"), cursor: first.nextCursor }), denied("ENTITY_SCOPE_DENIED"));
    for (const change of [{ limit: 2 }, { sessionId: "foreign-session" }, { entityType: "acp.session" },
      { sourceId: "runtime-trace" }, { cursor: "invalid" }]) {
      await assert.rejects(query({ ...selection, cursor: first.nextCursor, ...change }), denied("ENTITY_CURSOR_UNAVAILABLE"));
    }
    assert.equal(records.length, before);
    assert.equal(calls, 1);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries, business);
    // Controlled pressure uses the original store and a separate test-only producer/scope.
    const pressure = new RuntimeObservation({ projectId: root, sessionId: "fixture-retention-pressure" }, shared);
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
    assert.equal(calls, 1);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries, business);
    input.end(); await running;
    assert.equal(fragment, "");
  } finally {
    input.end(); await running.catch(() => {});
    await local?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
