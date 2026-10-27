import assert from "node:assert/strict";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";

test("dialog session rejection retires waits before callbacks and drains all callbacks after a throw", () => {
  const bus = new GatewayUserDialogBus(); const original = new Error("reject failed"); const calls: string[] = [];
  for (const requestId of ["first", "second"]) bus.register("session", { requestId, dialogKind: "input", toolCallId: requestId,
    toolName: "ask", event: { type: "user_dialog_request", requestId, dialogKind: "input", toolCallId: requestId, toolName: "ask", prompt: "Value?" },
    accepts: () => true, resolve() {}, reject() { calls.push(requestId); assert.equal(bus.hasPending("session", requestId), false);
      if (requestId === "first") throw original; } });
  let failure: unknown;
  try { bus.rejectSession("session", "closed"); } catch (error) { failure = error; }
  assert.deepEqual(calls, ["first", "second"]); assert.equal(bus.pendingCount("session"), 0);
  assert.ok(failure instanceof AggregateError); assert.ok(failure.errors.includes(original));
});

test("dialog consume fences synchronous settlement reentry and preserves retry after journal failure", () => {
  const bus = new GatewayUserDialogBus();
  let settlements = 0;
  const failure = new Error("journal unavailable");
  bus.register("session", { requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "ask",
    event: { type: "user_dialog_request", requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "ask", prompt: "Value?" },
    accepts: () => true, resolve() {}, reject() {}, onSettled() {
      settlements++;
      assert.equal(bus.hasPending("session", "request"), false);
      assert.equal(bus.consume("session", "request"), undefined);
      if (settlements === 1) throw failure;
    } });
  const claim = bus.claim("session", "request", 60_000);
  assert.equal(claim.claimed, true);
  assert.throws(() => bus.consume("session", "request"), error => error === failure);
  assert.equal(bus.pendingCount("session"), 1);
  assert.equal(bus.consumeForResponse("session", "request").reason, "lease_required");
  assert.ok(bus.consume("session", "request"));
  assert.equal(settlements, 2);
  assert.equal(bus.pendingCount("session"), 0);
});

test("dialog resolve failure is propagated once and cannot invent a successful handoff", () => {
  const bus = new GatewayUserDialogBus();
  const failure = new Error("owner rejected handoff");
  let calls = 0;
  const input = { sessionKey: "session", requestId: "request", result: { behavior: "answered" as const, value: "value" } };
  bus.register("session", { requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "ask",
    event: { type: "user_dialog_request", requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "ask", prompt: "Value?" },
    accepts: () => true, resolve() {
      calls++;
      assert.deepEqual(bus.respond(input), { delivered: false });
      throw failure;
    }, reject() {} });
  assert.throws(() => bus.respond(input), error => error === failure);
  assert.deepEqual(bus.respond(input), { delivered: false });
  assert.equal(calls, 1);
  assert.equal(bus.pendingCount("session"), 0);
  bus.dispose("closed");
});

test("dialog disposal drains every session despite cleanup and rejection callback failures", () => {
  const bus = new GatewayUserDialogBus();
  const failure = new Error("reject failed");
  const calls: string[] = [];
  for (const sessionKey of ["first", "second"]) bus.register(sessionKey, {
    requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "ask",
    event: { type: "user_dialog_request", requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "ask", prompt: "Value?" },
    accepts: () => true, resolve() {}, onSettled() { throw new Error("journal failed"); },
    reject() { calls.push(sessionKey); if (sessionKey === "first") throw failure; },
  });
  assert.throws(() => bus.dispose("closed"), AggregateError);
  assert.deepEqual(calls, ["first", "second"]);
  for (const key of calls) { assert.equal(bus.pendingCount(key), 0); assert.deepEqual(bus.list(key), []); }
  bus.dispose("again");
  assert.throws(() => bus.register("late", {} as never), { code: "USER_DIALOG_OWNER_CLOSED" });
});
