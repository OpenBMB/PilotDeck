import assert from "node:assert/strict";
import test from "node:test";
import { GatewayElicitationBus } from "../../src/gateway/elicitation/GatewayElicitationBus.js";

test("elicitation rejection removes original entries before callbacks and drains all callbacks after a throw", () => {
  const bus = new GatewayElicitationBus(); const original = new Error("callback failed"); const calls: string[] = [];
  for (const id of ["first", "second"]) bus.register("session", { requestId: id, toolCallId: id, toolName: "ask", resolve() {},
    reject() { calls.push(id); assert.equal(bus.hasPending("session", id), false); if (id === "first") throw original; } });
  let failure: unknown;
  try { bus.rejectSession("session", "closed"); } catch (error) { failure = error; }
  assert.deepEqual(calls, ["first", "second"]); assert.equal(bus.pendingCount("session"), 0);
  assert.ok(failure instanceof AggregateError); assert.ok(failure.errors.includes(original));
});

test("disposed elicitation bus rejects new registrations and preserves clean pending inventory", () => {
  const bus = new GatewayElicitationBus(); bus.dispose();
  assert.throws(() => bus.register("session", { requestId: "late", toolCallId: "call", toolName: "ask", resolve() {}, reject() {} }), /disposed/);
  assert.equal(bus.pendingCount("session"), 0);
});

test("elicitation disposal drains all sessions after a rejection callback throws", () => {
  const bus = new GatewayElicitationBus();
  const calls: string[] = [];
  for (const sessionKey of ["first", "second"]) bus.register(sessionKey, { requestId: "request", toolCallId: "tool", toolName: "ask",
    resolve() {}, reject() { calls.push(sessionKey); if (sessionKey === "first") throw new Error("reject failed"); } });
  assert.throws(() => bus.dispose(), AggregateError);
  assert.deepEqual(calls, ["first", "second"]);
  assert.equal(bus.pendingCount("first"), 0);
  assert.equal(bus.pendingCount("second"), 0);
  bus.dispose();
});
