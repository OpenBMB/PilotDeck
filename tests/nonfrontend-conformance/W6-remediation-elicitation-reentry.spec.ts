import assert from "node:assert/strict";
import test from "node:test";
import { getEventListeners } from "node:events";
import { GatewayElicitationBus } from "../../src/gateway/elicitation/GatewayElicitationBus.js";
import { GatewayElicitationChannel } from "../../src/gateway/elicitation/GatewayElicitationChannel.js";

test("synchronous elicitation answer leaves no abort listener or later cancellation event", async () => {
  const bus = new GatewayElicitationBus(); const controller = new AbortController(); const events: string[] = [];
  const channel = new GatewayElicitationChannel({ sessionKey: "session", bus, uuid: () => "original", timeoutMs: 10,
    emit(event) { events.push(event.type); if (event.type === "elicitation_request") {
      const pending = bus.consume("session", event.requestId); assert.ok(pending);
      pending.resolve({ type: "answered", answers: { Proceed: "yes" } });
    } } });
  const answer = await channel.askUser({ toolCallId: "call", toolName: "ask", signal: controller.signal,
    questions: [{ question: "Proceed", header: "Confirm", options: [{ label: "yes", description: "Yes" }] }] });
  const listenersAfterAnswer = getEventListeners(controller.signal, "abort").length;
  controller.abort(); await new Promise(resolve => setTimeout(resolve, 20)); await channel.dispose();
  assert.equal(listenersAfterAnswer, 0);
  assert.deepEqual(answer, { type: "answered", answers: { Proceed: "yes" } });
  assert.deepEqual(events, ["elicitation_request"]); assert.equal(bus.pendingCount("session"), 0);
});

test("throwing question deadline provider removes the admitted request and abort listener", async () => {
  const bus = new GatewayElicitationBus(); const controller = new AbortController(); const original = new Error("deadline failed");
  const channel = new GatewayElicitationChannel({ sessionKey: "session", bus, uuid: () => "original", emit() {},
    deadlinePolicy: { resolve() { throw original; } } });
  await assert.rejects(channel.askUser({ toolCallId: "call", toolName: "ask", signal: controller.signal, questions: [] }),
    error => error === original);
  assert.equal(bus.pendingCount("session"), 0);
  assert.equal(getEventListeners(controller.signal, "abort").length, 0);
  await channel.dispose();
});
