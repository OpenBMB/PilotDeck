import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { RuntimeEntityStore, type EntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { createStoredRuntimeObservation, JsonlRuntimeTraceSink } from "../../src/agent/runtime/observation/TraceStore.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { InProcessGateway, type InProcessGatewayOptions } from "../../src/gateway/client/InProcessGateway.js";

const change = (record: RuntimeRecord) => record.data.entityChange as EntityChange | undefined;

test("mixed original envelopes preserve identities and distinguish filtering, gaps and invalid metadata", () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ projectId: "p", sessionId: "s" }, { emit: record => records.push(record) });
  const release = observation.retainProducer();
  observation.record("diagnostic", "diagnostic");
  observation.record("commit", "commit", { entityChange: { entity: { type: "session.commit", id: "op",
    owner: "transcript", scope: "session" }, action: "commit", phase: "confirmed" } });
  release();
  const store = new RuntimeEntityStore();
  for (const record of records) store.emit(record);
  assert.deepEqual(store.query({ projectId: "p", sessionId: "s" }).reasons, []);
  assert.deepEqual(store.query({ projectId: "p", sessionId: "s" }).records, [records[2]]);
  const lost = new RuntimeEntityStore();
  for (const record of records.filter(record => record.producerSequence !== 2)) lost.emit(record);
  assert.deepEqual(lost.query({ projectId: "p", sessionId: "s" }).reasons, ["sequence_gap"]);
  lost.emit(records[1]);
  assert.deepEqual(lost.query({ projectId: "p", sessionId: "s" }).reasons, []);
  lost.emit({ ...records[3], eventId: "invalid", producerSequence: 5, data: { entityChange: {} } });
  assert.deepEqual(lost.query({ projectId: "p", sessionId: "s" }).reasons, ["invalid_entity_record"]);
  const bounded = new RuntimeEntityStore(1);
  bounded.emit(records[0]);
  bounded.emit(records[2]);
  assert.ok(bounded.query({ projectId: "p", sessionId: "s" }).reasons.includes("sequence_history_lost"));
});

for (const failure of ["none", "entity", "trace", "ack"] as const) {
  test(`actual Gateway host units and native commit share one root, failure=${failure}`, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-host-commit-"));
    await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: https://fixture.test/v1\n      apiKey: fixture\n      models:\n        test: {}\nrouter:\n  tokenSaver:\n    enabled: false\n  autoOrchestrate:\n    enabled: false\n  zeroUsageRetry:\n    enabled: false\n  stats:\n    enabled: true\n    filePath: " + join(root, "stats.json") + "\n");
    const entityRecords: { store: RuntimeEntityStore; record: RuntimeRecord }[] = [];
    const traceRecords: RuntimeRecord[] = [];
    const observations: RuntimeObservation[] = [];
    const flushes: Promise<void>[] = [];
    let sends = 0;
    let acceptedWrites = 0;
    const originalEmit = RuntimeEntityStore.prototype.emit;
    t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
      entityRecords.push({ store: this, record: structuredClone(record) });
      if (failure === "entity") throw new Error("injected entity failure");
      originalEmit.call(this, record);
    });
    const originalTrace = JsonlRuntimeTraceSink.prototype.emit;
    t.mock.method(JsonlRuntimeTraceSink.prototype, "emit", function(this: JsonlRuntimeTraceSink, record: RuntimeRecord) {
      traceRecords.push(structuredClone(record));
      if (failure === "trace") throw new Error("injected trace failure");
      originalTrace.call(this, record);
    });
    const originalFlush = JsonlRuntimeTraceSink.prototype.flush;
    const originalDeliver = JsonlRuntimeTraceSink.prototype.deliver;
    t.mock.method(JsonlRuntimeTraceSink.prototype, "deliver", function(this: JsonlRuntimeTraceSink, record: RuntimeRecord) {
      traceRecords.push(structuredClone(record));
      return originalDeliver.call(this, record);
    });
    t.mock.method(JsonlRuntimeTraceSink.prototype, "flush", function(this: JsonlRuntimeTraceSink) {
      const pending = originalFlush.call(this);
      flushes.push(pending);
      return pending;
    });
    const originalAccepted = JsonlTranscriptWriter.prototype.recordAcceptedInput;
    t.mock.method(JsonlTranscriptWriter.prototype, "recordAcceptedInput", async function(this: JsonlTranscriptWriter,
      ...args: Parameters<JsonlTranscriptWriter["recordAcceptedInput"]>) {
      acceptedWrites++;
      await originalAccepted.apply(this, args);
      if (failure === "ack") throw new Error("injected native acknowledgement loss");
    });
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
      env: { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: join(root, "trace"), PILOTDECK_RUNTIME_TRACE_MODE: "snapshot" },
      sessionTitleProviderFactory: () => ({ providerId: "fixture-null", generate: async () => null }),
      __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
        sends++;
        return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
          { headers: { "content-type": "text/event-stream" } });
      } }),
    });
    t.after(async () => { await local.dispose(); await Promise.all(flushes); await rm(root, { recursive: true, force: true }); });
    const options = (local.gateway as unknown as { options: InProcessGatewayOptions }).options;
    const factory = options.createTurnObservation!;
    options.createTurnObservation = input => { const observation = factory(input); observations.push(observation); return observation; };
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "session", projectKey: root, channelKey: "test",
      runId: "run", message: "Reply ok.", timeoutMs: 10_000 })) events.push(event);
    await observations[0].flush();
    const host = entityRecords.filter(({ record }) => change(record)?.entity.type === "host.unit.invocation"
      && String(record.data.stage).startsWith("host"));
    const commits = entityRecords.filter(({ record }) => change(record)?.entity.type === "session.commit");
    assert.ok(host.length > 0);
    assert.ok(commits.length > 0);
    assert.equal(observations.length, 1);
    assert.equal(new Set(entityRecords.map(row => row.store)).size, 1);
    const producerId = host[0].record.producerId;
    const originalRecords = entityRecords.filter(row => row.record.producerId === producerId).map(row => row.record);
    const ordered = (records: RuntimeRecord[]) => [...records].sort((a, b) => a.producerSequence - b.producerSequence);
    assert.deepEqual(ordered(traceRecords.filter(record => record.producerId === producerId)), ordered(originalRecords));
    assert.equal(new Set(originalRecords.map(record => record.eventId)).size, originalRecords.length);
    assert.deepEqual(ordered(originalRecords).map(record => record.producerSequence), originalRecords.map((_, index) => index + 1));
    assert.equal(originalRecords.filter(record => record.name === "producer.started").length, 1);
    assert.equal(originalRecords.filter(record => record.name === "producer.ended").length, 1);
    assert.equal(observations[0].droppedRecords > 0, failure === "entity" || failure === "trace");
    for (const { record } of [...host, ...commits]) {
      assert.equal(record.correlation.projectId, root);
      assert.equal(record.correlation.sessionId, "session");
      assert.equal(record.correlation.workspaceId, observations[0].correlation.workspaceId);
      assert.equal(record.producerId, producerId);
    }
    for (const { record } of host) {
      assert.equal(change(record)!.entity.id, record.data.invocationId);
      assert.equal(change(record)!.entity.owner, "host");
      assert.equal(change(record)!.related![0].id, record.data.unitId);
    }
    const store = host[0].store;
    const queries = [];
    for (const entityType of ["host.unit.invocation", "session.commit"]) {
      const query = { projectId: root, sessionId: "session", entityType, sourceId: "runtime-live" };
      const before = entityRecords.length;
      const first = await local.gateway.entitiesQuery!(query);
      assert.deepEqual((await local.gateway.entitiesQuery!(query)).records, first.records);
      assert.equal(entityRecords.length, before);
      queries.push(first);
    }
    const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "session" });
    const beforeReplay = entityRecords.length;
    for await (const _event of local.gateway.submitTurn({ sessionKey: "session", projectKey: root, channelKey: "test",
      runId: "run", message: "Reply ok.", timeoutMs: 10_000 })) {}
    assert.equal(entityRecords.length, beforeReplay);
    const accepted = history.entries.filter(entry => entry.type === "accepted_input");
    assert.equal(acceptedWrites, 1);
    assert.equal(accepted.length, 1);
    const inputCommit = commits.find(({ record }) => change(record)!.entity.id.endsWith(":accepted-input"))!.record;
    if (failure !== "entity") {
      const byId = await local.gateway.entitiesQuery!({ projectId: root, sessionId: "session", entityType: "session.commit",
        entityId: change(inputCommit)!.entity.id, sourceId: "runtime-live" });
      assert.deepEqual(byId.records.map(record => record.eventId), [inputCommit.eventId]);
    }
    const durable = await local.gateway.entitiesQuery!({ projectId: root, sessionId: "session", entityType: "session.commit" });
    assert.equal(durable.durability, "durable");
    assert.ok(durable.records.some(record => change(record)?.entity.id === change(inputCommit)!.entity.id));
    if (failure === "ack") {
      assert.equal(sends, 0);
      assert.equal(change(inputCommit)!.phase, "result_unknown");
      assert.equal(change(inputCommit)!.receiptId, undefined);
      assert.equal(host.some(({ record }) => record.data.unitId === "host.turn.commit-input" && change(record)!.phase === "confirmed"), false);
      assert.ok(events.some(event => event.type === "error"));
    } else {
      assert.equal(sends, 1);
      assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
      assert.equal(change(inputCommit)!.phase, "confirmed");
      assert.equal(change(inputCommit)!.receiptId, accepted[0].runtimeCommit?.receiptId);
      assert.equal(history.entries.filter(entry => entry.type === "turn_result").length, 1);
    }
    if (failure === "entity") assert.ok(queries.every(page => page.completeness === "unavailable"));
    else {
      assert.ok(queries.every(page => page.records.length > 0));
      for (const page of queries) for (const record of page.records) {
        const original = entityRecords.find(row => row.record.eventId === record.eventId)!.record;
        assert.equal(record.producerId, original.producerId);
        assert.equal(record.producerSequence, original.producerSequence);
        assert.equal(change(record)!.entity.id, change(original)!.entity.id);
      }
      assert.equal(store.query({ projectId: root, sessionId: "session" }).reasons.includes("sequence_gap"), false);
      assert.equal(store.query({ projectId: root, sessionId: "session" }).reasons.includes("invalid_entity_record"), false);
    }
    await local.dispose();
    const afterDispose = entityRecords.length;
    await local.dispose();
    assert.equal(entityRecords.length, afterDispose);
    assert.equal(acceptedWrites, 1);
    assert.equal(sends, failure === "ack" ? 0 : 1);
  });
}

test("fanout preserves strict trace delivery and never advertises memory as a delivery consumer", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-host-delivery-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const entity = new RuntimeEntityStore();
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const memory = createStoredRuntimeObservation(undefined, scope, {}, "correlation", entity);
  assert.equal(memory.hasDeliveryConsumer(), false);
  const observation = createStoredRuntimeObservation({ root }, scope, {}, "correlation", entity);
  assert.equal(observation.hasDeliveryConsumer(), true);
  const error = new Error("strict trace rejection");
  const originalDeliver = JsonlRuntimeTraceSink.prototype.deliver;
  t.mock.method(JsonlRuntimeTraceSink.prototype, "deliver", async () => { throw error; });
  await assert.rejects(observation.deliver("diagnostic", "strict", {}), caught => caught === error);
  await observation.flush();
  t.mock.method(JsonlRuntimeTraceSink.prototype, "deliver", originalDeliver);
  const throwingEntity = createStoredRuntimeObservation({ root }, scope, {}, "correlation", {
    emit() { throw new Error("entity rejection must not replace trace acceptance"); },
  });
  await throwingEntity.deliver("diagnostic", "strict-success", {});
  await throwingEntity.flush();
});

test("factory failure releases preflight admission and the absent factory uses the original path", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-host-factory-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: https://fixture.test/v1\n      apiKey: fixture\n      models:\n        test: {}\nrouter:\n  tokenSaver:\n    enabled: false\n  autoOrchestrate:\n    enabled: false\n  stats:\n    enabled: false\n");
  let sends = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    sessionTitleProviderFactory: () => ({ providerId: "fixture-null", generate: async () => null }),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
      sends++;
      return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } });
    } }),
  });
  t.after(async () => { await local.dispose(); await rm(root, { recursive: true, force: true }); });
  const options = (local.gateway as unknown as { options: InProcessGatewayOptions }).options;
  options.createTurnObservation = () => { throw new Error("injected factory failure"); };
  const submit = async (runId: string) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "session", projectKey: root,
      channelKey: "test", runId, message: "Reply ok.", timeoutMs: 10_000 })) events.push(event);
    return events;
  };
  const failed = await submit("factory-failed");
  assert.ok(failed.some(event => event.type === "error" && event.code === "gateway_observation_setup_failed"));
  assert.equal(sends, 0);
  delete options.createTurnObservation;
  const recovered = await submit("factory-default");
  assert.equal(recovered.some(event => event.type === "error"), false, JSON.stringify(recovered));
  assert.equal(recovered.filter(event => event.type === "turn_completed").length, 1);
  assert.equal(sends, 1);
});
