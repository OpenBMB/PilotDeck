import assert from "node:assert/strict";
import test from "node:test";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { GatewaySessionPermissionModeRegistry } from "../../src/gateway/permission/GatewaySessionPermissionModeRegistry.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const input = { sessionKey: "session", mode: "bypassPermissions" as const };

for (const outcome of ["accepted", "refused", "rejected"]) test(`Gateway publishes permission set only after host confirmation, ${outcome}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const original = new Error("original host mode failure");
  const modes = new GatewaySessionPermissionModeRegistry(); modes.transition("session", "plan", "default");
  const gateway = new InProcessGateway({ hasActiveTurn: () => false } as any, { permissionModes: modes,
    async setPermissionMode() { entered.resolve(); await gate.promise; if (outcome === "rejected") throw original; return { applied: outcome === "accepted" }; } });
  const pending = gateway.setPermissionMode(input).then(value => value, error => error); await entered.promise;
  try {
    assert.equal(modes.get("session"), "plan", "unconfirmed mode must not replace current mode"); assert.equal(modes.getBase("session"), "default");
    gate.resolve(); const result = await pending;
    if (outcome === "rejected") assert.equal(result, original); else assert.deepEqual(result, { applied: outcome === "accepted" });
    assert.equal(modes.get("session"), outcome === "accepted" ? "bypassPermissions" : "plan");
    assert.equal(modes.getBase("session"), outcome === "accepted" ? undefined : "default");
  } finally { gate.resolve(); await pending; await gateway.disposeAsync(); }
});

for (const fail of [false, true]) test(`Gateway publishes permission clear only after host settlement, fail=${fail}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const original = new Error("original clear failure");
  const modes = new GatewaySessionPermissionModeRegistry(); modes.transition("session", "plan", "default");
  const gateway = new InProcessGateway({ hasActiveTurn: () => false } as any, { permissionModes: modes,
    async clearPermissionMode() { entered.resolve(); await gate.promise; if (fail) throw original; } });
  const pending = gateway.clearPermissionMode(input).then(value => value, error => error); await entered.promise;
  try {
    assert.equal(modes.get("session"), "plan"); assert.equal(modes.getBase("session"), "default");
    gate.resolve(); assert.equal(await pending, fail ? original : undefined); assert.equal(modes.get("session"), fail ? "plan" : undefined);
  } finally { gate.resolve(); await pending; await gateway.disposeAsync(); }
});

for (const clear of [false, true]) test(`Gateway permission mutation fences same-session writes and submit, clear=${clear}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let writes = 0; let created = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession() { created++; throw new Error("must not create session while mode pending"); } });
  const host = async () => { writes++; if (writes === 1) { entered.resolve(); await gate.promise; } return { applied: true }; };
  const gateway = new InProcessGateway(router, { setPermissionMode: host, clearPermissionMode: async () => { await host(); } });
  const pending = clear ? gateway.clearPermissionMode(input) : gateway.setPermissionMode(input); await entered.promise;
  try {
    await assert.rejects(gateway.setPermissionMode(input), { code: "SESSION_BUSY" }); await assert.rejects(gateway.clearPermissionMode(input), { code: "SESSION_BUSY" });
    const events = []; for await (const event of gateway.submitTurn({ sessionKey: "session", channelKey: "test", message: "original" })) events.push(event);
    assert.equal((events[0] as any).code, "replace_turn_pending"); assert.equal(created, 0); assert.equal(writes, 1);
    gate.resolve(); await pending; await gateway.setPermissionMode(input); assert.equal(writes, 2);
  } finally { gate.resolve(); await pending; await gateway.disposeAsync(); await router.shutdown(); }
});

test("Gateway permission admission validates session and retains default provider behavior", async () => {
  const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false } as any, { permissionModes: modes });
  try {
    await assert.rejects(gateway.setPermissionMode({ ...input, sessionKey: " " }), { code: "INVALID_SESSION_KEY" });
    await assert.rejects(gateway.clearPermissionMode({ sessionKey: " " }), { code: "INVALID_SESSION_KEY" });
    assert.deepEqual(await gateway.setPermissionMode(input), { applied: true }); assert.equal(modes.get("session"), "bypassPermissions");
    await gateway.clearPermissionMode(input); assert.equal(modes.get("session"), undefined);
  } finally { await gateway.disposeAsync(); }
});

test("Gateway permission host settlement after disposal cannot republish volatile mode", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let writes = 0;
  const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false } as any, { permissionModes: modes,
    async setPermissionMode() { writes++; entered.resolve(); await gate.promise; return { applied: true }; } });
  const pending = gateway.setPermissionMode(input); await entered.promise;
  try {
    const closing = gateway.disposeAsync(); gate.resolve(); assert.deepEqual(await pending, { applied: true }); await closing;
    assert.equal(modes.get("session"), undefined, "late host acceptance must not resurrect disposed state");
    await assert.rejects(gateway.setPermissionMode(input), { code: "GATEWAY_DISPOSED" });
    await assert.rejects(gateway.clearPermissionMode(input), { code: "GATEWAY_DISPOSED" }); assert.equal(writes, 1);
  } finally { gate.resolve(); await pending; await gateway.disposeAsync(); }
});

for (const clear of [false, true]) test(`Gateway permission rejected host releases mutation reservation, clear=${clear}`, async () => {
  const original = new Error("host rejects once"); let fail = true; let writes = 0;
  const modes = new GatewaySessionPermissionModeRegistry(); modes.transition("session", "plan", "default");
  const host = async () => { writes++; if (fail) throw original; return { applied: true }; };
  const gateway = new InProcessGateway({ hasActiveTurn: () => false } as any, { permissionModes: modes,
    setPermissionMode: host, clearPermissionMode: async () => { await host(); } });
  const mutate = () => clear ? gateway.clearPermissionMode(input) : gateway.setPermissionMode(input);
  try {
    await assert.rejects(mutate(), error => error === original); assert.equal(modes.get("session"), "plan"); assert.equal(modes.getBase("session"), "default");
    fail = false; await mutate(); assert.equal(writes, 2); assert.equal(modes.get("session"), clear ? undefined : "bypassPermissions");
  } finally { await gateway.disposeAsync(); }
});

test("Gateway permission mutation keeps active-turn refusal and session-scoped reservation", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let writes = 0; let models = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => assert.fail("no session creation") });
  const gateway = new InProcessGateway(router, {
    async setPermissionMode(value) { writes++; if (value.sessionKey === "session") { entered.resolve(); await gate.promise; } return { applied: true }; },
    async sessionModelClear() { models++; },
  });
  router.beginTurn("busy", "run");
  try {
    await assert.rejects(gateway.setPermissionMode({ ...input, sessionKey: "busy" }), { code: "SESSION_BUSY" });
    await assert.rejects(gateway.clearPermissionMode({ sessionKey: "busy" }), { code: "SESSION_BUSY" });
    await assert.rejects(gateway.setPermissionMode({ ...input, mode: "invalid" as any }), { code: "INVALID_PERMISSION_MODE" });
    const pending = gateway.setPermissionMode(input); await entered.promise;
    try {
      await assert.rejects(gateway.sessionModelClear(input), { code: "SESSION_BUSY" }); assert.equal(models, 0);
      await gateway.setPermissionMode({ ...input, sessionKey: "other" }); assert.equal(writes, 2);
    } finally { gate.resolve(); await pending; }
    await gateway.sessionModelClear(input); assert.equal(models, 1);
  } finally { gate.resolve(); await gateway.disposeAsync(); await router.shutdown(); }
});

test("Gateway original Router submits only confirmed permission mode and retains plan base on refusal", async () => {
  const observed: any[] = []; const modes = new GatewaySessionPermissionModeRegistry(); modes.transition("session", "plan", "default");
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => ({ sessionId: "session", abort() {},
    snapshot() { return { sessionId: "session", messages: [], usage: {}, status: "idle", permissionDenials: [] }; },
    async *submit(_input: any, options: any) {
      observed.push({ mode: options.permissionMode, base: options.basePermissionMode });
      yield { type: "turn_started", sessionId: "session", turnId: options.turnId };
      yield { type: "turn_completed", sessionId: "session", turnId: options.turnId,
        result: { type: "success", sessionId: "session", turnId: options.turnId, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
          startedAt: "2026-10-23T00:00:00.000Z", completedAt: "2026-10-23T00:00:01.000Z" } };
    },
  } as any) });
  let applied = false; const gateway = new InProcessGateway(router, { permissionModes: modes, defaultPermissionMode: "default", setPermissionMode: async () => ({ applied }) });
  const submit = async () => { const events = []; for await (const event of gateway.submitTurn({ sessionKey: "session", channelKey: "test", message: "original" })) events.push(event);
    assert.ok(events.some(event => event.type === "turn_completed")); assert.equal(events.some(event => event.type === "error"), false); };
  try {
    assert.deepEqual(await gateway.setPermissionMode(input), { applied: false }); await submit();
    applied = true; await gateway.setPermissionMode(input); await submit(); await gateway.clearPermissionMode(input); await submit();
    assert.deepEqual(observed, [{ mode: "plan", base: "default" }, { mode: "bypassPermissions", base: "default" }, { mode: "default", base: "default" }]);
  } finally { await gateway.disposeAsync(); await router.shutdown(); }
});

for (const clear of [false, true]) for (const fail of [false, true]) test(`Gateway session close drains permission host before clearing, clear=${clear}, fail=${fail}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const routerGate = deferred<void>(); const routerEntered = deferred<void>();
  const original = new Error("original pending host failure"); let writes = 0; let closes = 0;
  const modes = new GatewaySessionPermissionModeRegistry(); modes.transition("session", "plan", "default");
  const host = async () => { writes++; entered.resolve(); await gate.promise; if (fail) throw original; return { applied: true }; };
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async close() { closes++; routerEntered.resolve(); await routerGate.promise; } } as any,
    { permissionModes: modes, setPermissionMode: host, clearPermissionMode: async () => { await host(); } });
  const mutation = (clear ? gateway.clearPermissionMode(input) : gateway.setPermissionMode(input)).then(value => value, error => error); await entered.promise;
  const closing = gateway.closeSession({ sessionKey: "session" }); let closed = false; void closing.then(() => { closed = true; });
  try {
    await new Promise<void>(done => setImmediate(done)); assert.equal(closes, 0, "Router close must follow original host settlement"); assert.equal(closed, false);
    await assert.rejects(gateway.setPermissionMode(input), { code: "SESSION_BUSY" }); await assert.rejects(gateway.clearPermissionMode(input), { code: "SESSION_BUSY" });
    const duplicate = gateway.closeSession({ sessionKey: "session" }); gate.resolve(); const result = await mutation; if (fail) assert.equal(result, original);
    await routerEntered.promise; assert.equal(closes, 1); await assert.rejects(gateway.setPermissionMode(input), { code: "SESSION_BUSY" });
    routerGate.resolve(); await Promise.all([closing, duplicate]); assert.equal(modes.get("session"), undefined); assert.equal(writes, 1);
    if (!fail) { await gateway.setPermissionMode(input); assert.equal(writes, 2); }
  } finally { gate.resolve(); routerGate.resolve(); await mutation; await closing; await gateway.disposeAsync(); }
});

test("Gateway reentrant host session close observes original permission settlement", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let closing!: Promise<void>; let closes = 0;
  const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async close() { closes++; } } as any, { permissionModes: modes,
    async setPermissionMode() { closing = gateway.closeSession({ sessionKey: "session" }); entered.resolve(); await gate.promise; return { applied: true }; } });
  const pending = gateway.setPermissionMode(input); await entered.promise;
  try {
    await new Promise<void>(done => setImmediate(done)); assert.equal(closes, 0); assert.equal(gateway.closeSession({ sessionKey: "session" }), closing);
    gate.resolve(); assert.deepEqual(await pending, { applied: true }); await closing; assert.equal(closes, 1); assert.equal(modes.get("session"), undefined);
  } finally { gate.resolve(); await pending; await closing; await gateway.disposeAsync(); }
});

test("Gateway failed session close releases its permission admission fence for retry", async () => {
  const original = new Error("Router close failure"); let fail = true; let closes = 0;
  const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async close() { closes++; if (fail) throw original; } } as any, { permissionModes: modes });
  try {
    await gateway.setPermissionMode(input); await assert.rejects(gateway.closeSession({ sessionKey: "session" }), error => error === original);
    assert.equal(modes.get("session"), "bypassPermissions"); await gateway.clearPermissionMode(input);
    fail = false; await gateway.closeSession({ sessionKey: "session" }); assert.equal(closes, 2); assert.equal(modes.get("session"), undefined);
  } finally { await gateway.disposeAsync(); }
});

test("Gateway disposal before deferred permission callback refuses host admission", async () => {
  let writes = 0; const gateway = new InProcessGateway({ hasActiveTurn: () => false } as any, { setPermissionMode: async () => { writes++; return { applied: true }; } });
  const pending = gateway.setPermissionMode(input); const rejected = assert.rejects(pending, { code: "GATEWAY_DISPOSED" });
  await gateway.disposeAsync(); await rejected; assert.equal(writes, 0);
});

for (const clear of [false, true]) for (const fail of [false, true]) test(`Gateway async disposal drains original permission host, clear=${clear}, fail=${fail}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const original = new Error("original disposing host failure");
  const modes = new GatewaySessionPermissionModeRegistry(); modes.transition("session", "plan", "default");
  const host = async () => { entered.resolve(); await gate.promise; if (fail) throw original; return { applied: true }; };
  const gateway = new InProcessGateway({ hasActiveTurn: () => false } as any, { permissionModes: modes, setPermissionMode: host, clearPermissionMode: async () => { await host(); } });
  const mutation = (clear ? gateway.clearPermissionMode(input) : gateway.setPermissionMode(input)).then(value => value, error => error); await entered.promise;
  const closing = gateway.disposeAsync(); let closed = false; void closing.then(() => { closed = true; });
  try {
    await new Promise<void>(done => setImmediate(done)); assert.equal(closed, false, "async disposal must wait original host settlement");
    assert.equal(gateway.disposeAsync(), closing); assert.equal(modes.get("session"), undefined);
    gate.resolve(); const result = await mutation; if (fail) assert.equal(result, original); else assert.deepEqual(result, clear ? undefined : { applied: true });
    await closing; assert.equal(modes.get("session"), undefined);
  } finally { gate.resolve(); await mutation; await closing; }
});

for (const fail of [false, true]) test(`Gateway async disposal drains admitted session close, fail=${fail}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const original = new Error("original Router close failure");
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async close() { entered.resolve(); await gate.promise; if (fail) throw original; } } as any);
  const sessionClose = gateway.closeSession({ sessionKey: "session" }).then(value => value, error => error); await entered.promise;
  const closing = gateway.disposeAsync(); let closed = false; void closing.then(() => { closed = true; });
  try {
    await new Promise<void>(done => setImmediate(done)); assert.equal(closed, false, "async disposal must wait original Router close");
    gate.resolve(); assert.equal(await sessionClose, fail ? original : undefined); await closing;
  } finally { gate.resolve(); await sessionClose; await closing; }
});

test("Gateway reentrant legacy disposal retains pending permission drain for async owner", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let closing!: Promise<void>; let writes = 0;
  const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async close() { assert.fail("no late Router close"); } } as any, { permissionModes: modes,
    async setPermissionMode() { writes++; gateway.dispose(); closing = gateway.disposeAsync(); entered.resolve(); await gate.promise; return { applied: true }; } });
  const mutation = gateway.setPermissionMode(input); await entered.promise; let closed = false; void closing.then(() => { closed = true; });
  try {
    await new Promise<void>(done => setImmediate(done)); assert.equal(closed, false); assert.equal(gateway.disposeAsync(), closing);
    await assert.rejects(gateway.closeSession({ sessionKey: "late" }), { code: "GATEWAY_DISPOSED" });
    gate.resolve(); assert.deepEqual(await mutation, { applied: true }); await closing; assert.equal(modes.get("session"), undefined); assert.equal(writes, 1);
  } finally { gate.resolve(); await mutation; await closing; }
});

test("Gateway disposal waits session close that is itself waiting permission settlement", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const routerGate = deferred<void>(); const routerEntered = deferred<void>();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async close() { routerEntered.resolve(); await routerGate.promise; } } as any,
    { async setPermissionMode() { entered.resolve(); await gate.promise; return { applied: true }; } });
  const mutation = gateway.setPermissionMode(input); await entered.promise; const sessionClose = gateway.closeSession({ sessionKey: "session" });
  const closing = gateway.disposeAsync(); let closed = false; void closing.then(() => { closed = true; });
  try {
    gate.resolve(); await mutation; await routerEntered.promise; await new Promise<void>(done => setImmediate(done)); assert.equal(closed, false);
    routerGate.resolve(); await sessionClose; await closing;
  } finally { gate.resolve(); routerGate.resolve(); await mutation; await sessionClose; await closing; }
});
