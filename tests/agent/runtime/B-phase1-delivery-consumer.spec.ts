import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

test("delivery capability reads the original sink without emitting or probing and survives scope forks", () => {
  let emits = 0, deliveries = 0, flushes = 0;
  const sinks = [undefined, { emit() { emits++; } }, {
    emit() { emits++; }, deliver() { deliveries++; }, async flush() { flushes++; },
  }];
  for (const [index, sink] of sinks.entries()) {
    const observation = new RuntimeObservation({}, sink);
    const expected = index === 2;
    assert.equal(observation.hasDeliveryConsumer(), expected);
    assert.equal(observation.child({ sessionId: "child" }).hasDeliveryConsumer(), expected);
    assert.equal(observation.remote(observation.correlation).hasDeliveryConsumer(), expected);
    assert.equal(observation.droppedRecords, 0);
  }
  assert.deepEqual([emits, deliveries, flushes], [0, 0, 0]);
});
