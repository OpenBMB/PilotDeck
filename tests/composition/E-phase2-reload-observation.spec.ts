import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import type { SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

for (const failingOldSink of [false, true]) test(`registry reload preserves producer and query ownership, old sink failure=${failingOldSink}`,
  { timeout: 20_000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-reload-observation-"));
    await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router:
  tokenSaver: { enabled: false }
  autoOrchestrate: { enabled: false }
  zeroUsageRetry: { enabled: false }
  stats: { enabled: true, filePath: ${JSON.stringify(join(root, "stats.json"))} }
model:
  providers:
    test: { protocol: openai, url: https://fixture.test/v1, apiKey: fixture, models: { test: {} } }
`);
    const records: RuntimeRecord[] = [];
    const turns: { turnId: string; events: { type: string }[] }[] = [];
    const counts = { sends: 0, creates: 0, stops: 0, disposals: 0, failedEnds: 0 };
    let oldProducer: string | undefined;
    const emit = RuntimeEntityStore.prototype.emit;
    t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
      records.push(structuredClone(record));
      if (failingOldSink && record.producerId === oldProducer && record.name === "producer.ended") {
        counts.failedEnds++;
        throw new Error("old generation sink failure");
      }
      emit.call(this, record);
    });
    const provider: SessionExecutionProvider = { id: "reload-counted", contractVersion: 1,
      async probe() { return { ready: true, providerId: this.id }; }, async dispose() {},
      async createSession(binding) {
        counts.creates++;
        const world = createNodeExecutionWorldBundle({ projectRoot: root, sandboxMode: "danger-full-access" });
        return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world,
          async stop() { counts.stops++; await world.dispose(); }, async dispose() { counts.disposals++; await world.dispose(); } };
      },
    };
    const local = createLocalGateway({ projectRoot: root, pilotHome: root,
      env: { PILOTDECK_STORAGE_ROOT: join(root, "trace"), PILOTDECK_TELEMETRY_DISABLED: "1" },
      sessionTitleProviderFactory: () => ({ providerId: "null-title", generate: async () => null }),
      sessionExecutionProvider: provider, sessionExecutionStorageRoot: join(root, "execution"),
      __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
        counts.sends++;
        return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
          { headers: { "content-type": "text/event-stream" } });
      } }),
    });
    let release = () => {};
    t.after(async () => { release(); await local.dispose(); });
    const old = local.registry.resolve(root);
    oldProducer = records.find(record => record.name === "producer.started" && record.data.entityChange)?.producerId;
    assert.ok(oldProducer);
    let admitted!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { admitted = resolve; });
    const held = local.registry.withPublicModelRuntime(old, undefined, async () => { admitted(); await gate; });
    await ready;
    const stream = async (turnId: string) => {
      const events = [];
      for await (const event of local.gateway.submitTurn({ projectKey: root, sessionKey: "same", channelKey: "test",
        runId: turnId, message: "Reply ok without tools.", allowedTools: [] })) events.push(event);
      turns.push({ turnId, events });
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
      assert.equal(events.filter(event => event.type === "error" || event.type === "tool_call_started").length, 0);
      await local.gateway.closeSession({ sessionKey: "same" });
    };
    await stream("old-turn");
    const oldSnapshot = structuredClone(records.filter(record => record.producerId === oldProducer));
    await local.registry.reload();
    const next = local.registry.resolve(root);
    assert.notEqual(next, old);
    assert.equal(old.runtimeState, "retired");
    assert.equal(records.filter(record => record.producerId === oldProducer && record.name === "producer.ended").length, 0);
    await stream("new-turn");
    release();
    await held;
    assert.equal(records.filter(record => record.producerId === oldProducer && record.name === "producer.ended").length, 1);
    const attempts = records.filter(record => record.name === "model.stats.recorded");
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0].producerId, oldProducer);
    assert.notEqual(attempts[1].producerId, oldProducer);
    assert.deepEqual(records.filter(record => record.producerId === oldProducer).slice(0, oldSnapshot.length), oldSnapshot);
    for (const record of attempts) assert.equal(record.correlation.projectId, root);
    const query = { projectId: root, sessionId: "same", entityType: "model.attempt",
      sourceId: "host.unit.invocation+model.attempt+model.stats.producer+model.stats.source+session.commit+session.execution" };
    const before = records.length;
    const first = await local.gateway.entitiesQuery!(query);
    const second = await local.gateway.entitiesQuery!(query);
    assert.deepEqual(second.records, first.records);
    assert.equal(first.records.length, 2);
    assert.deepEqual(new Set(first.records.map(record => record.correlation.turnId)), new Set(["old-turn", "new-turn"]));
    assert.equal(records.length, before);
    assert.equal(first.completeness, "incomplete");
    await local.dispose();
    assert.equal(records.filter(record => record.producerId === attempts[1].producerId && record.name === "producer.ended").length, 1);
    assert.deepEqual(counts, { sends: 2, creates: 2, stops: 0, disposals: 2, failedEnds: Number(failingOldSink) });
    await writeFile(join(root, "acceptance.json"), JSON.stringify({ failingOldSink, counts, turns, records, first, second }, null, 2));
    t.diagnostic(`artifact=${join(root, "acceptance.json")}`);
  });
