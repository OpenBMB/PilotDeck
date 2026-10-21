import assert from "node:assert/strict";
import test from "node:test";
import { createStoredRuntimeObservation, JsonlRuntimeTraceSink } from "../../../src/agent/runtime/observation/TraceStore.js";
import type { RuntimeObservationSink, RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

const sample: RuntimeRecord = { schemaVersion: 1, eventId: "event", producerId: "producer", producerSequence: 1,
  timestamp: "2026-10-21T00:00:00.000Z", kind: "diagnostic", name: "sample", correlation: { traceId: "trace", spanId: "span" }, data: {} };
function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("fanout preserves every original emit and flush failure while its observation consumer diagnoses aggregates", async t => {
  const traceFailure = new Error("trace-original"); const entityFailure = new Error("entity-original");
  const traceGate = gate(); const entityGate = gate(); const bothEntered = gate();
  let emitCalls = 0; let flushCalls = 0;
  t.mock.method(JsonlRuntimeTraceSink.prototype, "emit", () => { emitCalls++; throw traceFailure; });
  t.mock.method(JsonlRuntimeTraceSink.prototype, "flush", async () => { if (++flushCalls === 2) bothEntered.resolve(); await traceGate.promise; throw traceFailure; });
  const observation = createStoredRuntimeObservation({ root: "/unused-test-root" }, { workspaceId: "w", sessionId: "s", turnId: "t" }, {}, "correlation", {
    emit() { emitCalls++; throw entityFailure; },
    async flush() { if (++flushCalls === 2) bothEntered.resolve(); await entityGate.promise; throw entityFailure; },
  });
  // Inspect the existing composed sink to verify propagation before the public consumer diagnoses it.
  const sink = (observation as unknown as { sink: RuntimeObservationSink }).sink;
  assert.throws(() => sink.emit(sample), error => error instanceof AggregateError
    && error.errors[0] === traceFailure && error.errors[1] === entityFailure);
  assert.equal(emitCalls, 2);
  let settled = false;
  const flushing = sink.flush!().then(() => { settled = true; }, error => {
    settled = true; assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [traceFailure, entityFailure]);
    assert.equal(error.errors[0], traceFailure); assert.equal(error.errors[1], entityFailure);
  });
  await bothEntered.promise; assert.equal(settled, false);
  traceGate.resolve(); await Promise.resolve(); assert.equal(settled, false);
  entityGate.resolve(); await flushing;
  const writes: string[] = []; const write = process.stderr.write;
  process.stderr.write = ((value: unknown) => { writes.push(String(value)); return true; }) as typeof write;
  try {
    observation.record("diagnostic", "failed-record"); await observation.flush();
  } finally { process.stderr.write = write; }
  assert.equal(emitCalls, 4); assert.equal(flushCalls, 4); assert.equal(observation.droppedRecords, 2);
  assert.deepEqual(writes, ["[runtime-observation:record] level=warn diagnostic failed thrownType=object\n",
    "[runtime-observation:flush] level=warn diagnostic failed thrownType=object\n"]);
});

test("fanout diagnostics tolerate stderr failure without skipping siblings or replacing strict delivery cause", async t => {
  const original = new Error("original-delivery"); let entities = 0; let flushes = 0;
  t.mock.method(JsonlRuntimeTraceSink.prototype, "emit", () => { throw original; });
  t.mock.method(JsonlRuntimeTraceSink.prototype, "deliver", async () => { throw original; });
  t.mock.method(JsonlRuntimeTraceSink.prototype, "flush", async () => { flushes++; throw original; });
  const observation = createStoredRuntimeObservation({ root: "/unused-test-root" }, { workspaceId: "w", sessionId: "s", turnId: "t" }, {}, "correlation", {
    emit() { entities++; throw new Error("entity-failure"); },
    async flush() { flushes++; throw new Error("entity-flush-failure"); },
  });
  const write = process.stderr.write; let writes = 0;
  process.stderr.write = (() => { writes++; throw new Error("stderr-failure"); }) as typeof write;
  try {
    observation.record("diagnostic", "failed-record"); await observation.flush();
    await assert.rejects(observation.deliver("diagnostic", "strict-delivery", {}), error => error === original);
  } finally { process.stderr.write = write; }
  assert.equal(entities, 2); assert.equal(flushes, 2); assert.equal(writes, 3);
  assert.equal(observation.droppedRecords, 2);
});
