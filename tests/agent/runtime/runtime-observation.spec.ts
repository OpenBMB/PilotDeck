import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeObservation, observeGenerator, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { ObservationBuffer } from "../../../src/agent/runtime/observation/ObservationBuffer.js";
import { LifecycleUnitEvents } from "../../../src/agent/lifecycle/lifecycleUnits.js";
import { validateModuleMessage } from "../../../src/agent/modules/protocol.js";

test("runtime correlation preserves business identity and maps old unit invocation explicitly", async () => {
  const records: RuntimeRecord[] = [];
  const root = new RuntimeObservation({ runId: "host-run", operationId: "operation", sessionId: "s", turnId: "t" }, { emit: r => records.push(r) });
  const child = root.child({ operationId: "child", parentOperationId: "operation" });
  const events = new LifecycleUnitEvents();
  child.run(() => {
    events.emit({ type: "started", sessionId: "s", turnId: "t", runId: "host-run", unitId: "u", stage: "stage", invocationId: "unit-call" });
    events.emit({ type: "completed", sessionId: "s", turnId: "t", runId: "host-run", unitId: "u", stage: "stage", invocationId: "unit-call", durationMs: 1, decision: "proceed" });
  });
  assert.equal(records[0].correlation.traceId, root.correlation.traceId);
  assert.equal(records[0].correlation.unitInvocationId, "unit-call");
  assert.equal(records[0].correlation.modelInvocationId, undefined);
  assert.equal(records[0].correlation.spanId, records[1].correlation.spanId);
  assert.equal(records[0].correlation.parentSpanId, child.correlation.spanId);
  assert.deepEqual(records.map(r => r.producerSequence), [1, 2]);
});

test("logger fields cannot overwrite identity and sink failures cannot replace a business error", async () => {
  const records: RuntimeRecord[] = [];
  const scope = new RuntimeObservation({ runId: "real" }, { emit: r => records.push(r) });
  scope.logger().log("info", "diagnostic", { runId: "fake", traceId: "fake" });
  assert.equal(records[0].correlation.runId, "real");
  const broken = new RuntimeObservation({}, { emit: () => { throw new Error("sink"); }, flush: async () => { throw new Error("flush"); } });
  broken.logger().log("error", "broken");
  await broken.flush();
  assert.equal(broken.droppedRecords, 2);
  const error = new Error("business");
  await assert.rejects(broken.run(async () => { broken.record("diagnostic", "broken"); throw error; }), e => e === error);
});

test("strict delivery requires a sink capability and preserves the original acceptance error", async () => {
  const observation = new RuntimeObservation();
  await assert.rejects(observation.deliver("request", "missing", {}), error =>
    (error as { code?: string }).code === "AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE");

  const failure = new Error("delivery failed");
  const records: RuntimeRecord[] = [];
  const delivered = new RuntimeObservation({}, {
    emit: record => records.push(record),
    deliver: () => { throw failure; },
  });
  await assert.rejects(delivered.deliver("request", "strict", { copied: { value: 1 } }), error => error === failure);
  assert.deepEqual(records, []);
});

test("strict delivery awaits acceptance and rejects a full observation buffer without eviction", async () => {
  const buffer = new ObservationBuffer(1);
  const observation = new RuntimeObservation({}, buffer);
  let accepted = false;
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const sink = {
    emit: buffer.emit.bind(buffer),
    async deliver(record: RuntimeRecord) {
      await waiting;
      await buffer.deliver(record);
      accepted = true;
    },
  };
  const gated = new RuntimeObservation({}, sink);
  const pending = gated.deliver("request", "awaited", { value: 1 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(accepted, false);
  release();
  await pending;
  assert.equal(accepted, true);

  await assert.rejects(observation.deliver("request", "full", { value: 2 }), error =>
    (error as { code?: string }).code === "OBSERVATION_BUFFER_CAPACITY_EXCEEDED");
  assert.equal(buffer.snapshot().records.length, 1);
});

test("generator scope includes cancellation cleanup and does not leak into the consumer", async () => {
  const scope = new RuntimeObservation();
  let cleaned = false;
  async function* generate() {
    assert.equal(RuntimeObservation.current(), scope);
    try { yield 1; } finally { assert.equal(RuntimeObservation.current(), scope); cleaned = true; }
  }
  const stream = observeGenerator(scope, generate());
  await stream.next();
  assert.equal(RuntimeObservation.current(), undefined);
  await stream.return(undefined as never);
  assert.equal(cleaned, true);
});

test("bounded observation replay retains original IDs and reports overflow", () => {
  const buffer = new ObservationBuffer(2);
  const scope = new RuntimeObservation({}, buffer);
  for (let i = 0; i < 4; i++) scope.record("diagnostic", "test", { i });
  const first = buffer.snapshot();
  assert.deepEqual(first.records.map(r => r.producerSequence), [3, 4]);
  assert.deepEqual(first.gaps.map(g => [g.from, g.through]), [[1, 2]]);
  assert.deepEqual(buffer.snapshot(), first);
  const batch = { kind: "observation", schemaVersion: 1, runId: "r", operationId: "o", ...first, ended: true };
  assert.deepEqual(validateModuleMessage(batch), { ok: true });
  assert.equal(validateModuleMessage({ ...batch, records: [{ ...first.records[0], producerSequence: -1 }] }).ok, false);
  assert.equal(validateModuleMessage({ ...batch, gaps: [{ ...first.gaps[0], through: 0 }] }).ok, false);
  const other = new ObservationBuffer();
  new RuntimeObservation({}, other).record("diagnostic", "restart");
  assert.notEqual(first.records[0].producerId, other.snapshot().records[0].producerId);
});

test("producer ends only after all owning completion boundaries release", () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit: record => records.push(record) });
  const gateway = observation.retainProducer();
  const handle = observation.retainProducer();
  const runner = observation.retainProducer();
  runner(); runner();
  assert.equal(records.filter(record => record.name === "producer.ended").length, 0);
  observation.record("lifecycle", "turn.settled"); handle();
  observation.record("lifecycle", "delivery.drained"); gateway();
  assert.deepEqual(records.map(record => record.name), ["producer.started", "turn.settled", "delivery.drained", "producer.ended"]);
});

test("child and remote inherit trusted root scope despite replacement fields and remote correlation", () => {
  const records: RuntimeRecord[] = [];
  const scope = { projectId: "project", workspaceId: "workspace", actorId: "actor" };
  const forged = { projectId: "other-project", workspaceId: "other-workspace", actorId: "other-actor" };
  const root = new RuntimeObservation(scope, { emit: record => records.push(record) });
  const child = root.child({ ...forged, operationId: "child" });
  const remote = child.remote({ ...root.correlation, ...forged, traceId: "remote-trace", spanId: "remote-span" }, forged);
  const nested = remote.child(forged);
  for (const observation of [child, remote, nested]) {
    observation.record("diagnostic", "scope");
    assert.equal(Object.isFrozen(observation.correlation), true);
  }
  for (const record of records) {
    assert.deepEqual({ projectId: record.correlation.projectId, workspaceId: record.correlation.workspaceId,
      actorId: record.correlation.actorId }, scope);
    assert.equal(record.schemaVersion, 1);
  }
  assert.equal(child.correlation.operationId, "child");
  assert.equal(remote.correlation.traceId, "remote-trace");
  assert.equal(remote.correlation.parentSpanId, "remote-span");
});

test("legacy roots remain usable and cannot acquire scope from child or remote claims", () => {
  const records: RuntimeRecord[] = [];
  const root = new RuntimeObservation({}, { emit: record => records.push(record) });
  const claimed = { projectId: "claimed-project", workspaceId: "claimed-workspace", actorId: "claimed-actor" };
  const child = root.child(claimed);
  const remote = child.remote({ ...root.correlation, ...claimed }, claimed);
  const releases = [root, child, remote].map(observation => observation.retainProducer());
  child.record("diagnostic", "legacy");
  for (const release of releases) release();
  assert.equal(records.filter(record => record.name === "producer.started").length, 1);
  assert.equal(records.filter(record => record.name === "producer.ended").length, 1);
  for (const record of records) {
    assert.equal(record.correlation.projectId, undefined);
    assert.equal(record.correlation.workspaceId, undefined);
    assert.equal(record.correlation.actorId, undefined);
  }
});

test("child and remote owners share one producer completion barrier in every final-owner position", () => {
  for (const order of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
    const records: RuntimeRecord[] = [];
    let flushes = 0;
    const root = new RuntimeObservation({}, {
      emit: record => records.push(record),
      flush: async () => { flushes++; },
    });
    const child = root.child({ operationId: "child" });
    const remote = child.remote(child.correlation, { operationId: "remote" });
    const scopes = [root, child, remote];
    const releases = scopes.map(scope => scope.retainProducer());
    assert.equal(records.filter(record => record.name === "producer.started").length, 1);
    for (const index of order.slice(0, -1)) {
      scopes[index].record("lifecycle", "owner.drained");
      releases[index](); releases[index]();
      assert.equal(records.filter(record => record.name === "producer.ended").length, 0);
      assert.equal(flushes, 0);
    }
    const last = order.at(-1)!;
    scopes[last].record("lifecycle", "owner.drained");
    releases[last](); releases[last]();
    assert.equal(records.filter(record => record.name === "producer.ended").length, 1);
    assert.equal(records.at(-1)?.name, "producer.ended");
    assert.equal(flushes, 1);
    assert.equal(new Set(records.map(record => record.producerId)).size, 1);
    assert.deepEqual(records.map(record => record.producerSequence), [1, 2, 3, 4, 5]);
  }
});
