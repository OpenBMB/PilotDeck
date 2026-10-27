import assert from "node:assert/strict";
import test from "node:test";
import { GatewayPermissionBus } from "../../src/gateway/permission/GatewayPermissionBus.js";
import { GatewayInteractionCoordinator } from "../../src/gateway/client/GatewayInteractionCoordinator.js";
import { createNativeInteractionReconnectPort } from "../../src/interaction/index.js";

function contains(error: unknown, expected: Error): boolean {
  return error === expected || error instanceof AggregateError && error.errors.some(item => contains(item, expected));
}

for (const mode of ["rejectSession", "denySession"] as const) {
  test(`permission ${mode} retires every original request before callbacks and drains callback failures`, () => {
    const bus = new GatewayPermissionBus();
    const failure = new Error("first terminal callback failed");
    const calls: string[] = [];
    const registrations: Array<{ readonly active: boolean }> = [];
    for (const id of ["first", "second"]) {
      const settled = () => {
        calls.push(id);
        assert.equal(bus.pendingCount("session"), 0);
        assert.deepEqual(bus.snapshot("session"), []);
        assert.ok(registrations.every(item => !item.active));
        assert.equal(bus.consume("session", "second"), undefined);
        if (id === "first") throw failure;
      };
      registrations.push(bus.register("session", { requestId: id, toolCallId: id, toolName: "write_file",
        resolve(value) { assert.equal(value.decision, "deny"); assert.equal(value.reason, "closed"); settled(); },
        reject(error) { assert.equal(error.message, "closed"); settled(); } }));
    }
    assert.throws(() => bus[mode]("session", "closed"), error => contains(error, failure));
    assert.deepEqual(calls, ["first", "second"]);
    assert.equal(bus.pendingCount("session"), 0);
    bus.dispose();
  });
}

test("permission disposal drains all sessions and seals callback registration after failure", () => {
  const bus = new GatewayPermissionBus();
  const failure = new Error("deny failed");
  const calls: string[] = [];
  for (const session of ["first", "second"]) bus.register(session, {
    requestId: "request", toolCallId: "call", toolName: "write_file", reject() { assert.fail("expected deny"); },
    resolve() {
      calls.push(session);
      assert.throws(() => bus.register("late", { requestId: "late", toolCallId: "late", toolName: "write_file",
        resolve() {}, reject() {} }), /disposed/);
      if (session === "first") throw failure;
    },
  });
  assert.throws(() => bus.dispose(), error => contains(error, failure));
  assert.deepEqual(calls, ["first", "second"]);
  assert.equal(bus.pendingCount("first") + bus.pendingCount("second"), 0);
  bus.dispose();
});

test("permission provider release failures retain all terminal callbacks and retire registration before reentry", () => {
  const native = createNativeInteractionReconnectPort();
  const failure = new Error("provider release failed");
  const calls: string[] = [];
  let bus: GatewayPermissionBus;
  const reconnect = { ...native, register(input: Parameters<typeof native.register>[0]) {
    const registration = native.register(input);
    return { ...registration, dispose() {
      assert.equal(bus.hasPending(input.ownerId, input.requestId), false);
      registration.dispose();
      if (input.requestId === "first") throw failure;
    } };
  } };
  bus = new GatewayPermissionBus(reconnect);
  for (const id of ["first", "second"]) bus.register("session", { requestId: id, toolCallId: id, toolName: "write_file",
    resolve() { calls.push(id); }, reject() {} });
  assert.throws(() => bus.denySession("session", "closed"), error => contains(error, failure));
  assert.deepEqual(calls, ["first", "second"]);
  assert.deepEqual(bus.snapshot("session"), []);
  const registration = bus.register("session", { requestId: "first", toolCallId: "first", toolName: "write_file",
    resolve() { assert.fail("disposed request cannot resolve"); }, reject() {} });
  assert.throws(() => registration.dispose(), error => contains(error, failure));
  assert.equal(registration.active, false);
  assert.equal(bus.consume("session", "first"), undefined);
  registration.dispose();
  bus.dispose();
});

test("coordinator turn rejection drains permission decisions after elicitation callback failure", () => {
  const coordinator = new GatewayInteractionCoordinator();
  const failure = new Error("question reject failed");
  const calls: string[] = [];
  coordinator.getElicitationBus().register("session", { requestId: "question", toolCallId: "question", toolName: "ask",
    resolve() {}, reject() { calls.push("question"); throw failure; } });
  coordinator.getPermissionBus().register("session", { requestId: "approval", toolCallId: "approval", toolName: "write_file",
    resolve(value) { assert.equal(value.decision, "deny"); calls.push("permission"); }, reject() {} });
  assert.throws(() => coordinator.rejectPendingTurn("session", "turn ended"), error => contains(error, failure));
  assert.deepEqual(calls, ["question", "permission"]);
  assert.deepEqual(coordinator.getReconnectPort().snapshot("session"), []);
  coordinator.dispose("done");
});

test("coordinator session close drains reconnect and grants while preserving each cleanup failure", () => {
  const native = createNativeInteractionReconnectPort();
  const questionFailure = new Error("question reject failed");
  const reconnectFailure = new Error("owner release failed");
  const grantsFailure = new Error("grant release failed");
  const calls: string[] = [];
  const coordinator = new GatewayInteractionCoordinator({ reconnectPort: { ...native,
    disposeOwner(session) { calls.push("reconnect"); native.disposeOwner(session); throw reconnectFailure; } },
    permissionGrants: { grant: () => true, allowRules: () => [], dispose() {},
      closeSession() { calls.push("grants"); throw grantsFailure; } } });
  coordinator.reconnect({ sessionKey: "session", nextBinding: { connectionId: "original", generation: 1 } });
  coordinator.getElicitationBus().register("session", { requestId: "question", toolCallId: "question", toolName: "ask",
    resolve() {}, reject() { calls.push("question"); throw questionFailure; } });
  coordinator.getPermissionBus().register("session", { requestId: "approval", toolCallId: "approval", toolName: "write_file",
    resolve(value) { assert.equal(value.decision, "deny"); calls.push("permission"); }, reject() {} });
  assert.throws(() => coordinator.closeSession("session", "closed"), error =>
    [questionFailure, reconnectFailure, grantsFailure].every(failure => contains(error, failure)));
  assert.deepEqual(calls, ["question", "permission", "reconnect", "grants"]);
  assert.equal(native.currentBinding("session"), undefined);
  assert.deepEqual(native.snapshot("session"), []);
  coordinator.dispose("done");
});

test("coordinator disposal drains all owners after grant and callback failures", () => {
  const native = createNativeInteractionReconnectPort();
  const grantsFailure = new Error("grant dispose failed");
  const questionFailure = new Error("question reject failed");
  const permissionFailure = new Error("approval deny failed");
  const calls: string[] = [];
  const coordinator = new GatewayInteractionCoordinator({ reconnectPort: { ...native,
    dispose() { calls.push("reconnect"); native.dispose(); } },
    permissionGrants: { grant: () => true, allowRules: () => [], closeSession() {},
      dispose() { calls.push("grants"); throw grantsFailure; } } });
  coordinator.reconnect({ sessionKey: "session", nextBinding: { connectionId: "original", generation: 1 } });
  coordinator.getElicitationBus().register("session", { requestId: "question", toolCallId: "question", toolName: "ask",
    resolve() {}, reject() { calls.push("question"); throw questionFailure; } });
  coordinator.getPermissionBus().register("session", { requestId: "approval", toolCallId: "approval", toolName: "write_file",
    resolve() { calls.push("permission"); throw permissionFailure; }, reject() {} });
  assert.throws(() => coordinator.dispose("closed"), error =>
    [grantsFailure, questionFailure, permissionFailure].every(failure => contains(error, failure)));
  assert.deepEqual(calls, ["grants", "question", "permission", "reconnect"]);
  assert.equal(coordinator.getElicitationBus().pendingCount("session"), 0);
  assert.equal(coordinator.getPermissionBus().pendingCount("session"), 0);
  assert.equal(native.currentBinding("session"), undefined);
  assert.deepEqual(native.snapshot("session"), []);
});
