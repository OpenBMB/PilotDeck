import assert from "node:assert/strict";
import test from "node:test";
import { GatewayUserDialogBus } from "../../src/gateway/user-dialog/GatewayUserDialogBus.js";
import { GatewayUserDialogChannel } from "../../src/gateway/user-dialog/GatewayUserDialogChannel.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import type { GatewayUserDialogRequestEvent, GatewayUserDialogResponseInput } from "../../src/gateway/protocol/types.js";

async function pending(now = () => new Date()) {
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => assert.fail("dialog commands must not create a session") }), { now });
  let publish!: (request: GatewayUserDialogRequestEvent) => void;
  const published = new Promise<GatewayUserDialogRequestEvent>(resolve => { publish = resolve; });
  const controller = new AbortController();
  const channel = new GatewayUserDialogChannel({ sessionKey: "session", projectKey: "/project",
    bus: gateway.getUserDialogBus(), emit(event) { if (event.type === "user_dialog_request") publish(event); } });
  const answer = channel.requestInput({ toolCallId: "original-tool", toolName: "request_user_input", prompt: "Value?", signal: controller.signal });
  const event = await published;
  const input: GatewayUserDialogResponseInput = { sessionKey: "session", projectKey: "/project",
    requestId: event.requestId, wait: event.wait, result: { behavior: "answered", value: "original answer" } };
  return { gateway, controller, answer, event, input };
}

test("same validated answer returns the original owner handoff confirmation and conflict never executes twice", async () => {
  const f = await pending();
  try {
    assert.equal(f.event.wait?.id, f.event.requestId);
    assert.equal(f.event.wait?.operationId, "original-tool");
    assert.equal(f.event.wait?.recovery, "process-local");
    const accepted = await f.gateway.respondUserDialog(f.input);
    assert.deepEqual(await f.answer, { type: "answered", value: "original answer" });
    assert.equal(accepted.confirmation?.level, "process-local");
    assert.equal(accepted.confirmation?.handoff, "confirmed");
    assert.equal(accepted.confirmation?.consumption, "unavailable");
    const original = structuredClone(accepted);
    accepted.confirmation!.id = "caller-mutated";
    assert.deepEqual(await f.gateway.respondUserDialog(structuredClone(f.input)), original);
    await assert.rejects(f.gateway.respondUserDialog({ ...f.input, result: { behavior: "answered", value: "conflict" } }),
      { code: "USER_DIALOG_RESPONSE_CONFLICT" });
    assert.equal(f.gateway.getUserDialogBus().pendingCount("session"), 0);
  } finally { f.controller.abort(); f.gateway.dispose(); }
});

test("pending and settled retries validate original scope, operation, generation and applicable renderer lease", async () => {
  const f = await pending();
  try {
    const lease = await f.gateway.claimUserDialog!({ sessionKey: "session", requestId: f.event.requestId, ttlMs: 1000 });
    assert.equal(lease.claimed, true);
    if (!lease.claimed) return;
    const valid = { ...f.input, leaseId: lease.leaseId };
    for (const settled of [false, true]) {
      for (const invalid of [
        { ...valid, projectKey: "/other" },
        { ...valid, wait: { ...f.event.wait!, generation: "stale" } },
        { ...valid, wait: { ...f.event.wait!, operationId: "other-tool" } },
        { ...valid, wait: { ...f.event.wait!, scope: { sessionId: "other", projectKey: "/project" } } },
      ]) await assert.rejects(f.gateway.respondUserDialog(invalid), { code: "USER_DIALOG_IDENTITY_MISMATCH" });
      await assert.rejects(f.gateway.respondUserDialog({ ...valid, leaseId: "other-lease" }), { code: "USER_DIALOG_LEASE_REQUIRED" });
      assert.deepEqual(await f.gateway.respondUserDialog({ ...valid, sessionKey: "other" }), { delivered: false });
      if (!settled) assert.equal((await f.gateway.respondUserDialog(valid)).delivered, true);
    }
    assert.deepEqual(await f.answer, { type: "answered", value: "original answer" });
  } finally { f.controller.abort(); f.gateway.dispose(); }
});

test("owner cancellation wins before answer, while cancellation after handoff cannot undo the answer", async () => {
  const aborted = await pending();
  try {
    aborted.controller.abort();
    assert.deepEqual(await aborted.answer, { type: "cancelled", reason: "aborted" });
    assert.deepEqual(await aborted.gateway.respondUserDialog(aborted.input), { delivered: false });
  } finally { aborted.gateway.dispose(); }
  const answered = await pending();
  try {
    const original = await answered.gateway.respondUserDialog(answered.input);
    answered.controller.abort();
    assert.deepEqual(await answered.answer, { type: "answered", value: "original answer" });
    assert.deepEqual(await answered.gateway.respondUserDialog(answered.input), original);
  } finally { answered.gateway.dispose(); }
  const cancelled = await pending();
  try {
    const input = { ...cancelled.input, result: { behavior: "cancelled" as const, reason: "dismissed" } };
    const original = await cancelled.gateway.respondUserDialog(input);
    assert.deepEqual(await cancelled.answer, { type: "cancelled", reason: "dismissed" });
    assert.deepEqual(await cancelled.gateway.respondUserDialog(input), original);
    await assert.rejects(cancelled.gateway.respondUserDialog(cancelled.input), { code: "USER_DIALOG_RESPONSE_CONFLICT" });
  } finally { cancelled.gateway.dispose(); }
});

test("terminal capacity and TTL never evict pending waits or recreate an expired confirmation", () => {
  let now = 0;
  const bus = new GatewayUserDialogBus({ now: () => new Date(now) });
  let resolutions = 0;
  function register(id: string) {
    const event: GatewayUserDialogRequestEvent = { type: "user_dialog_request", requestId: id, dialogKind: "input",
      toolCallId: id, toolName: "request_user_input", prompt: "Value?", wait: { id,
        owner: "gateway-user-dialog-channel", scope: { sessionId: "session" }, operationId: id,
        generation: "original-generation", reason: "user-input", inputKind: "input", recovery: "process-local", confirmation: "process-local" } };
    bus.register("session", { requestId: id, dialogKind: "input", toolCallId: id, toolName: event.toolName,
      event, accepts: value => typeof value === "string", resolve() { resolutions++; }, reject() {} });
    return { sessionKey: "session", requestId: id, wait: event.wait, result: { behavior: "answered" as const, value: "value" } };
  }
  const pending = register("still-pending");
  const first = register("first");
  bus.respond(first);
  for (let index = 0; index < 256; index++) { now++; bus.respond(register(`terminal-${index}`)); }
  assert.equal(bus.priorResponse(first), undefined);
  assert.equal(bus.hasPending("session", pending.requestId), true);
  const last = { ...first, requestId: "terminal-255", wait: { ...first.wait!, id: "terminal-255", operationId: "terminal-255" } };
  assert.equal(bus.priorResponse(last)?.delivered, true);
  now += 5 * 60_000;
  assert.equal(bus.priorResponse(last), undefined);
  assert.equal(bus.respond(last), undefined);
  assert.equal(bus.pendingCount("session"), 1);
  assert.equal(bus.hasPending("session", pending.requestId), true);
  assert.equal(resolutions, 257);
  bus.dispose("closed");
  assert.deepEqual(bus.respond(pending), { delivered: false });
  assert.throws(() => register("after-close"), { code: "USER_DIALOG_OWNER_CLOSED" });
});

test("structured answer comparison uses a validated copy before owner handoff can mutate it", () => {
  const bus = new GatewayUserDialogBus();
  const event: GatewayUserDialogRequestEvent = { type: "user_dialog_request", requestId: "form", dialogKind: "form",
    toolCallId: "form-tool", toolName: "request_user_form", prompt: "Form?", schema: { type: "object" },
    wait: { id: "form", owner: "gateway-user-dialog-channel", scope: { sessionId: "session" }, operationId: "form-tool",
      generation: "form-generation", reason: "user-input", inputKind: "form", recovery: "process-local", confirmation: "process-local" } };
  let resolutions = 0;
  bus.register("session", { requestId: "form", dialogKind: "form", toolCallId: "form-tool", toolName: event.toolName,
    event, accepts: value => Boolean(value && typeof value === "object"),
    resolve(answer) { resolutions++; if (answer.type === "answered") (answer.value as { nested: { value: string } }).nested.value = "owner mutation"; },
    reject() {} });
  const input: GatewayUserDialogResponseInput = { sessionKey: "session", requestId: "form", wait: structuredClone(event.wait),
    result: { behavior: "answered", value: { nested: { value: "original" } } } };
  const original = bus.respond(input);
  assert.deepEqual(bus.respond(structuredClone(input)), original);
  assert.equal(resolutions, 1);
  assert.deepEqual(input.result, { behavior: "answered", value: { nested: { value: "original" } } });
  bus.dispose("closed");
});
