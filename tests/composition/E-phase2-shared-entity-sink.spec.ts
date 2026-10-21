import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { RuntimeEntityStore, type EntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";
import type { RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";

const liveSource = "host.unit.invocation+model.attempt+model.stats.producer+model.stats.source+session.commit+session.execution";

for (const failingSink of [false, true]) test(`production C and D share the Gateway entity sink, failingSink=${failingSink}`, async t => {
  const root = await mkdtemp(join(tmpdir(), "E-two-producers-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: https://fixture.test/v1\n      apiKey: fixture\n      models:\n        test: {}\n");
  let sends = 0, creates = 0, stops = 0, disposals = 0;
  const storeEmits: { store: RuntimeEntityStore; name: string; type: string }[] = [];
  const originalEmit = RuntimeEntityStore.prototype.emit;
  t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
    storeEmits.push({ store: this, name: record.name, type: (record.data.entityChange as EntityChange)?.entity.type });
    if (failingSink) throw new Error("injected entity sink failure");
    originalEmit.call(this, record);
  });
  const provider: SessionExecutionProvider = { id: "fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: "fixture" }; }, async dispose() {},
    async createSession(binding) { creates++; return { sandboxKey: binding.sandboxKey, generation: binding.generation,
      guestCwd: "/workspace", world: {} as never, async stop() { stops++; }, async dispose() { disposals++; } }; },
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    sessionExecutionProvider: provider, sessionExecutionStorageRoot: join(root, "execution"),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
      sends++;
      return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } });
    } }),
  });
  t.after(async () => { await local.dispose(); await rm(root, { recursive: true, force: true }); });
  const runtime = local.registry.resolve(root);
  const lease = await runtime.createSessionExecution!({ sessionKey: "same", generation: 1 });
  for await (const _event of runtime.router.stream({ provider: "test", model: "test", messages: [
    { role: "user", content: [{ type: "text", text: "fixture" }] },
  ] }, { sessionId: "same", turnId: "turn", runId: "run", logicalCallId: "call", projectPath: root, isMainAgent: true })) {}
  await lease.handle.stop("done");
  await lease.release();
  assert.deepEqual({ sends, creates, stops, disposals }, { sends: 1, creates: 1, stops: 1, disposals: 1 });
  const modelRecords = storeEmits.filter(row => row.type === "model.attempt");
  assert.equal(modelRecords.length, 1);
  assert.ok(storeEmits.some(row => row.type === "session.execution"));
  assert.equal(new Set(storeEmits.map(row => row.store)).size, 1);
  const first = await local.gateway.entitiesQuery!({ projectId: root, sessionId: "same", sourceId: liveSource });
  const before = storeEmits.length;
  const second = await local.gateway.entitiesQuery!({ projectId: root, sessionId: "same", sourceId: liveSource });
  assert.deepEqual(second.records, first.records);
  assert.equal(storeEmits.length, before);
  assert.equal(sends, 1);
  if (!failingSink) {
    assert.equal(first.records.length, 7);
    assert.equal(new Set(first.records.map(record => record.eventId)).size, 7);
    assert.ok(first.records.some(record => (record.data.entityChange as EntityChange).entity.type === "model.attempt"));
    assert.ok(first.reasons.includes("model_stats_not_invocation_history"));
    assert.equal(first.completeness, "incomplete");
  } else assert.equal(first.completeness, "unavailable");
  await local.dispose();
  assert.equal(storeEmits.filter(row => row.name === "producer.ended").length, 1);
  const ended = storeEmits.length;
  await local.dispose();
  assert.equal(storeEmits.length, ended);
  assert.deepEqual({ sends, creates, stops, disposals }, { sends: 1, creates: 1, stops: 1, disposals: 1 });
});
