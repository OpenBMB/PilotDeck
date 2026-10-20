import assert from "node:assert/strict";
import test from "node:test";
import { GatewayTurnEventCoordinator } from "../../src/gateway/client/GatewayTurnEventCoordinator.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

test("D: an old run's cleanup cannot detach a newer run's event sink", () => {
  const coordinator = new GatewayTurnEventCoordinator();
  const oldEvents: GatewayEvent[] = [];
  const newEvents: GatewayEvent[] = [];
  coordinator.start("s", "old", event => { oldEvents.push(event); });
  coordinator.start("s", "new", event => { newEvents.push(event); });
  coordinator.retainTerminal("s", "old");
  try {
    assert.equal(coordinator.emit("s", { type: "turn_completed", runId: "new", usage: {}, finishReason: "completed" }), true);
    assert.equal(oldEvents.length, 0);
    assert.equal(newEvents.length, 1);
    assert.equal(coordinator.snapshot({ sessionKey: "s" }).active, true);
  } finally {
    coordinator.dispose();
  }
});
