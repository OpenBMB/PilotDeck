import assert from "node:assert/strict";
import test from "node:test";
import type { LifecycleUnitEvent } from "../../../src/agent/lifecycle/lifecycleUnits.js";
import { LifecycleUnitEvents } from "../../../src/agent/lifecycle/lifecycleUnits.js";
import { isEntityChange } from "../../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

const identity = { sessionId: "session", turnId: "turn", runId: "run", unitId: "unit", stage: "hostStart", invocationId: "invocation" };

test("lifecycle entity metadata preserves each original event and never confirms cancellation or skips", () => {
  const events: LifecycleUnitEvent[] = [
    { ...identity, type: "started" },
    { ...identity, type: "completed", durationMs: 1, decision: "stop" },
    { ...identity, type: "failed", durationMs: 2, error: "original failure" },
    { ...identity, type: "cancelled", durationMs: 3 },
    ...(["retry", "stop", "failed", "cancelled", "precondition"] as const).map(reason =>
      ({ ...identity, type: "skipped" as const, durationMs: 0 as const, reason })),
  ];
  for (const event of events) {
    const records: RuntimeRecord[] = [];
    const observation = new RuntimeObservation({ projectId: "project", operationId: "operation" }, { emit: record => records.push(record) });
    observation.lifecycle(event);
    assert.equal(records.length, 1);
    const record = records[0]!;
    const { entityChange, ...original } = record.data;
    assert.deepEqual(original, event);
    assert.equal(isEntityChange(entityChange), true);
    assert.deepEqual(entityChange, {
      entity: { type: "host.unit.invocation", id: event.invocationId, owner: "host", scope: "session" },
      related: [{ type: "host.unit", id: event.unitId, owner: "host", scope: "session" }],
      action: event.type,
      phase: event.type === "started" ? "started" : event.type === "completed" ? "confirmed" : "failed",
      ...(event.type === "skipped" ? { reason: event.reason }
        : event.type === "failed" || event.type === "cancelled" ? { reason: event.type } : {}),
    });
    assert.equal(record.correlation.projectId, "project");
    assert.equal(record.correlation.operationId, "operation");
    assert.equal(record.correlation.sessionId, event.sessionId);
    assert.equal(record.correlation.turnId, event.turnId);
    assert.equal(record.correlation.runId, event.runId);
    assert.equal(record.correlation.unitId, event.unitId);
    assert.equal(record.correlation.unitInvocationId, event.invocationId);
    assert.equal(record.schemaVersion, 1);
  }
});

test("original lifecycle dispatch retains single-record deduplication and invocation span identity", () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit: record => records.push(record) });
  const events = new LifecycleUnitEvents();
  observation.run(() => {
    for (let i = 0; i < 2; i++) events.emit({ ...identity, type: "started" });
    for (let i = 0; i < 2; i++) events.emit({ ...identity, type: "cancelled", durationMs: 1 });
  });
  assert.deepEqual(records.map(record => record.name), ["unit.started", "unit.cancelled"]);
  assert.deepEqual(records.map(record => record.producerSequence), [1, 2]);
  assert.equal(records[0]!.producerId, records[1]!.producerId);
  assert.equal(records[0]!.correlation.spanId, records[1]!.correlation.spanId);
  assert.equal(records[0]!.correlation.parentSpanId, observation.correlation.spanId);
  assert.equal(records[1]!.correlation.parentSpanId, observation.correlation.spanId);
});

test("throwing observation sink does not change lifecycle delivery or retry a terminal record", () => {
  const failure = new Error("original business failure");
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit(record) { records.push(record); throw new Error("sink failed"); } });
  const events = new LifecycleUnitEvents();
  const received: LifecycleUnitEvent[] = [];
  events.subscribe(event => { received.push(event); });
  const terminal: LifecycleUnitEvent = { ...identity, type: "failed", durationMs: 1, error: failure.message };
  assert.throws(() => observation.run(() => {
    events.emit({ ...identity, type: "started" });
    events.emit(terminal);
    events.emit(terminal);
    throw failure;
  }), error => error === failure);
  assert.equal(records.length, 2);
  assert.equal(observation.droppedRecords, 2);
  assert.deepEqual(received.map(event => event.type), ["started", "failed", "failed"]);
  assert.deepEqual(records.map(record => record.name), ["unit.started", "unit.failed"]);
});
