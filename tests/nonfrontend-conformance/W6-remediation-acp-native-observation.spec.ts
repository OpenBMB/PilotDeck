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
import { RuntimeEntityStore, type EntityChange, type EntitySourcePage } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}

for (const failingSink of [false, true]) {
  test(`W6 ACP native CLI shares observation owners and waits durable input and terminal acknowledgements, failingSink=${failingSink}`, { timeout: 20000 }, async t => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "w6-acp-native-")));
    const input = new PassThrough(), output = new PassThrough();
    const inputWritten = gate(), releaseInput = gate(), turnWritten = gate(), releaseTurn = gate();
    const records: Array<{ store: RuntimeEntityStore; record: RuntimeRecord }> = [];
    const messages: Array<Record<string, unknown>> = [];
    let fragment = "", changed = gate(), calls = 0;
    let local: ReturnType<typeof createLocalGateway> | undefined;
    let shared: RuntimeEntityStore | undefined;
    const originalEmit = RuntimeEntityStore.prototype.emit;
    t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
      records.push({ store: this, record: structuredClone(record) });
      if (failingSink) throw new Error("original entity sink unavailable");
      originalEmit.call(this, record);
    });
    const originalInput = JsonlTranscriptWriter.prototype.recordAcceptedInput;
    t.mock.method(JsonlTranscriptWriter.prototype, "recordAcceptedInput", async function(this: JsonlTranscriptWriter,
      ...args: Parameters<JsonlTranscriptWriter["recordAcceptedInput"]>) {
      await originalInput.apply(this, args);
      inputWritten.open(); await releaseInput.promise;
    });
    const originalTurn = JsonlTranscriptWriter.prototype.recordTurnResult;
    t.mock.method(JsonlTranscriptWriter.prototype, "recordTurnResult", async function(this: JsonlTranscriptWriter,
      ...args: Parameters<JsonlTranscriptWriter["recordTurnResult"]>) {
      await originalTurn.apply(this, args);
      turnWritten.open(); await releaseTurn.promise;
    });
    output.on("data", chunk => {
      fragment += String(chunk);
      while (fragment.includes("\n")) {
        const index = fragment.indexOf("\n");
        messages.push(JSON.parse(fragment.slice(0, index)) as Record<string, unknown>);
        fragment = fragment.slice(index + 1);
        changed.open(); changed = gate();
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
        assert.ok(shared);
        local = createLocalGateway({ ...options, pilotHome: root, env: { PILOT_HOME: root },
          sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
          __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
            calls++;
            return new Response('data: {"choices":[{"delta":{"content":"original answer"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
              { headers: { "content-type": "text/event-stream" } });
          } }),
        });
        return local;
      },
    });
    void running.catch(() => {});
    const send = (id: number, method: string, params: unknown) => input.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    const wait = async (id: number) => {
      for (;;) {
        const found = messages.find(message => message.id === id);
        if (found) return found;
        await Promise.race([changed.promise, running.then(() => { throw new Error("CLI stopped before response"); })]);
      }
    };
    const persisted = async (): Promise<AgentTranscriptEntry[]> => {
      return (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries;
    };
    let sessionId = "";
    try {
      send(1, "initialize", { protocolVersion: 1 });
      assert.equal((await wait(1)).error, undefined);
      send(2, "session/new", { cwd: root, mcpServers: [] });
      const created = await wait(2);
      assert.equal(created.error, undefined);
      sessionId = (created.result as { sessionId: string }).sessionId;
      assert.ok(sessionId);
      send(3, "session/prompt", { sessionId, prompt: [{ type: "text", text: "Reply original answer." }] });
      await inputWritten.promise;
      assert.equal(calls, 0);
      assert.equal(messages.some(message => message.id === 3), false);
      const accepted = (await persisted()).filter(entry => entry.type === "accepted_input");
      assert.equal(accepted.length, 1);
      assert.ok(accepted[0].runtimeCommit?.receiptId);
      const runId = accepted[0].turnId;
      assert.ok(runId);
      releaseInput.open();
      await turnWritten.promise;
      assert.equal(calls, 1);
      assert.equal(messages.some(message => message.id === 3), false);
      assert.equal((await persisted()).filter(entry => entry.type === "turn_result").length, 1);
      releaseTurn.open();
      assert.deepEqual((await wait(3)).result, { stopReason: "end_turn" });
      assert.equal(messages.filter(message => message.id === 3).length, 1);
      assert.ok(messages.some(message => message.method === "session/update" && JSON.stringify(message).includes("original answer")));
      assert.ok(local && shared);
      assert.ok(records.every(row => row.store === shared));
      const change = (record: RuntimeRecord) => record.data.entityChange as EntityChange | undefined;
      const prepare = records.find(row => change(row.record)?.entity.type === "acp.session" && change(row.record)?.action === "prepare");
      assert.ok(prepare);
      assert.equal(change(prepare.record)?.entity.id, sessionId);
      assert.equal(change(prepare.record)?.entity.owner, "AcpGatewayAdapter");
      const commit = records.find(row => change(row.record)?.entity.type === "session.commit"
        && change(row.record)?.entity.id.endsWith(":accepted-input"));
      assert.ok(commit);
      assert.equal(change(commit.record)?.receiptId, accepted[0].runtimeCommit?.receiptId);
      assert.equal(change(commit.record)?.phase, "confirmed");
      for (const entityType of ["acp.session", "session.commit"]) {
        const query = { projectId: root, sessionId, entityType, sourceId: "runtime-live" };
        const before = records.length;
        const first: EntitySourcePage = await local.gateway.entitiesQuery!(query);
        assert.deepEqual((await local.gateway.entitiesQuery!(query)).records, first.records);
        assert.equal(records.length, before);
        if (failingSink) assert.equal(first.completeness, "unavailable");
        else {
          assert.ok(first.records.length > 0);
          for (const record of first.records) {
            const original = records.find(row => row.record.eventId === record.eventId)?.record;
            assert.ok(original);
            assert.equal(record.producerId, original.producerId);
            assert.equal(record.producerSequence, original.producerSequence);
            assert.equal(record.timestamp, original.timestamp);
            assert.equal(record.kind, original.kind);
            assert.equal(record.name, original.name);
            assert.equal(record.correlation.projectId, undefined);
            assert.equal(record.correlation.sessionId, sessionId.replaceAll(root, "[project]"));
            const originalChange = change(original);
            assert.ok(originalChange);
            assert.deepEqual(change(record), { ...originalChange,
              entity: { ...originalChange.entity, id: originalChange.entity.id.replaceAll(root, "[project]"),
                scope: "authorized-session" },
              beforeRevision: originalChange.beforeRevision, afterRevision: originalChange.afterRevision,
              receiptId: originalChange.receiptId,
            });
          }
        }
      }
      assert.equal(new Set(records.map(row => row.record.eventId)).size, records.length);
      input.end();
      await running;
      assert.equal(fragment, "");
      assert.equal(calls, 1);
      assert.equal(records.filter(row => change(row.record)?.entity.type === "acp.session" && change(row.record)?.action === "prepare").length, 1);
      assert.equal(records.filter(row => change(row.record)?.entity.type === "acp.session" && change(row.record)?.action === "dispose").length, 0);
      const cold = await persisted();
      assert.equal(cold.filter(entry => entry.type === "accepted_input").length, 1);
      const results = cold.filter(entry => entry.type === "turn_result");
      assert.equal(results.length, 1);
      assert.ok(results[0].type === "turn_result" && results[0].result.type === "success");
      assert.equal(results[0].turnId, runId);
    } finally {
      releaseInput.open(); releaseTurn.open(); input.end();
      await running.catch(() => {});
      await local?.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });
}
