import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { GatewaySessionPermissionModeRegistry } from "../../src/gateway/permission/GatewaySessionPermissionModeRegistry.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";

function deferred() { let done!: () => void; const promise = new Promise<void>(resolve => { done = resolve; }); return { promise, resolve: done }; }
const projectKey = resolve("project-original");
const input = { sessionKey: "session", projectKey, mode: "bypassPermissions" as const };
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

for (const clear of [false, true]) for (const fail of [false, true]) test(`Gateway project close waits scoped permission settlement, clear=${clear}, fail=${fail}`, async () => {
  const gate = deferred(); const entered = deferred(); const routerGate = deferred(); const routerEntered = deferred();
  const original = new Error("original project permission failure"); let writes = 0; let closes = 0; let resumes = 0;
  const modes = new GatewaySessionPermissionModeRegistry(); modes.transition("session", "plan", "default");
  const host = async () => { writes++; entered.resolve(); await gate.promise; if (fail) throw original; return { applied: true }; };
  const gateway = new InProcessGateway({ hasActiveTurn: () => false,
    async closeProject(key: string) { assert.equal(key, projectKey); closes++; routerEntered.resolve(); await routerGate.promise; return ["materialized"]; },
    resumeProject() { resumes++; },
  } as any, { permissionModes: modes, setPermissionMode: host, clearPermissionMode: async () => { await host(); } });
  const mutation = (clear ? gateway.clearPermissionMode(input) : gateway.setPermissionMode(input)).then(value => value, error => error); await entered.promise;
  const closing = gateway.closeProjectSessions({ projectKey });
  try {
    await flush(); assert.equal(closes, 0, "Router project close must follow scoped host settlement");
    await assert.rejects(gateway.setPermissionMode({ ...input, sessionKey: "new" }), { code: "SESSION_BUSY" });
    await assert.rejects(gateway.clearPermissionMode({ ...input, sessionKey: "new" }), { code: "SESSION_BUSY" });
    await assert.rejects(gateway.closeProjectSessions({ projectKey, resume: true }), { code: "SESSION_BUSY" }); assert.equal(resumes, 0);
    const duplicate = gateway.closeProjectSessions({ projectKey }); gate.resolve(); const result = await mutation; if (fail) assert.equal(result, original);
    await routerEntered.promise; assert.equal(closes, 1); await assert.rejects(gateway.setPermissionMode({ ...input, sessionKey: "new" }), { code: "SESSION_BUSY" });
    routerGate.resolve(); const results = await Promise.all([closing, duplicate]);
    for (const result of results) assert.deepEqual(new Set(result.sessionKeys), new Set(["materialized", "session"]));
    assert.equal(modes.get("session"), undefined); assert.equal(modes.getBase("session"), undefined); assert.equal(writes, 1);
    await assert.rejects(gateway.setPermissionMode(input), { code: "SESSION_BUSY" });
    await assert.rejects(gateway.setPermissionMode({ sessionKey: "session", mode: "default" }), { code: "SESSION_BUSY" });
    await gateway.closeProjectSessions({ projectKey, resume: true }); assert.equal(resumes, 1);
    if (!fail) { await gateway.setPermissionMode(input); assert.equal(writes, 2); }
  } finally { gate.resolve(); routerGate.resolve(); await mutation; await closing; await gateway.disposeAsync(); }
});

test("Gateway project close waits only the original selected project", async () => {
  const gate = deferred(); const entered = deferred(); let closes = 0; const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async closeProject() { closes++; return []; } } as any, { permissionModes: modes,
    async setPermissionMode(value) { if (value.projectKey !== projectKey) { entered.resolve(); await gate.promise; } return { applied: true }; } });
  const other = gateway.setPermissionMode({ ...input, sessionKey: "other", projectKey: resolve("project-other") }); await entered.promise;
  try { assert.deepEqual(await gateway.closeProjectSessions({ projectKey }), { sessionKeys: [] }); assert.equal(closes, 1);
    gate.resolve(); await other; assert.equal(modes.get("other"), "bypassPermissions");
  } finally { gate.resolve(); await other; await gateway.disposeAsync(); }
});

test("Gateway closing project seals original turn and preparation before Router creation", async () => {
  const gate = deferred(); const entered = deferred(); let created = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession() { created++; throw new Error("no project admission while closing"); } });
  const gateway = new InProcessGateway(router, { async setPermissionMode() { entered.resolve(); await gate.promise; return { applied: true }; } });
  const mutation = gateway.setPermissionMode(input); await entered.promise; const closing = gateway.closeProjectSessions({ projectKey });
  try {
    const events = []; for await (const event of gateway.submitTurn({ ...input, sessionKey: "new", channelKey: "test", message: "original" })) events.push(event);
    assert.equal(events.length, 1); assert.equal(events[0]?.type, "error"); assert.equal((events[0] as any).code, "SESSION_BUSY");
    await assert.rejects(gateway.prepareSession({ sessionKey: "new", projectKey, channelKey: "test" }), { code: "SESSION_BUSY" }); assert.equal(created, 0);
  } finally { gate.resolve(); await mutation; await closing; await gateway.disposeAsync(); await router.shutdown(); }
});

test("Gateway reentrant project close is inventoried before host callback returns", async () => {
  const gate = deferred(); const entered = deferred(); let closing!: Promise<{ sessionKeys: string[] }>; let closes = 0;
  const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async closeProject() { closes++; return []; } } as any, { permissionModes: modes,
    async setPermissionMode() { closing = gateway.closeProjectSessions({ projectKey }); entered.resolve(); await gate.promise; return { applied: true }; } });
  const mutation = gateway.setPermissionMode(input); await entered.promise;
  try { await flush(); assert.equal(closes, 0); gate.resolve(); await mutation; assert.deepEqual(await closing, { sessionKeys: ["session"] }); assert.equal(modes.get("session"), undefined); }
  finally { gate.resolve(); await mutation; await closing; await gateway.disposeAsync(); }
});

test("Gateway project failure retains original error and pause until explicit resume", async () => {
  const original = new Error("original Router project close failure"); let fail = true; let closes = 0; let resumes = 0;
  const modes = new GatewaySessionPermissionModeRegistry();
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async closeProject() { closes++; if (fail) throw original; return []; }, resumeProject() { resumes++; } } as any, { permissionModes: modes });
  try {
    await gateway.setPermissionMode(input); await assert.rejects(gateway.closeProjectSessions({ projectKey }), error => error === original);
    assert.equal(modes.get("session"), "bypassPermissions"); await assert.rejects(gateway.clearPermissionMode(input), { code: "SESSION_BUSY" });
    fail = false; assert.deepEqual(await gateway.closeProjectSessions({ projectKey }), { sessionKeys: ["session"] }); assert.equal(closes, 2); assert.equal(modes.get("session"), undefined);
    await gateway.closeProjectSessions({ projectKey, resume: true }); await gateway.setPermissionMode(input); assert.equal(resumes, 1);
  } finally { await gateway.disposeAsync(); }
});

for (const fail of [false, true]) test(`Gateway disposal waits original project close settlement, fail=${fail}`, async () => {
  const gate = deferred(); const entered = deferred(); const original = new Error("original project close failure");
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async closeProject() { entered.resolve(); await gate.promise; if (fail) throw original; return []; } } as any);
  const projectClose = gateway.closeProjectSessions({ projectKey }).then(value => value, error => error); await entered.promise;
  const closing = gateway.disposeAsync(); let closed = false; void closing.then(() => { closed = true; });
  try {
    await flush(); assert.equal(closed, false); await assert.rejects(gateway.closeProjectSessions({ projectKey: resolve("late") }), { code: "GATEWAY_DISPOSED" });
    await assert.rejects(gateway.closeProjectSessions({ projectKey, resume: true }), { code: "SESSION_BUSY" });
    gate.resolve(); assert.deepEqual(await projectClose, fail ? original : { sessionKeys: [] }); await closing;
  } finally { gate.resolve(); await projectClose; await closing; }
});

test("Gateway original Router project close removes only selected runtime and permission state", async () => {
  const modes = new GatewaySessionPermissionModeRegistry();
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: context => ({ sessionId: context.sessionKey, abort() {},
    snapshot() { return { sessionId: context.sessionKey, messages: [], usage: {}, status: "idle", permissionDenials: [] }; },
  } as any) });
  const gateway = new InProcessGateway(router, { permissionModes: modes });
  const otherProject = resolve("project-other");
  try {
    await router.getOrCreate({ sessionKey: "session", projectKey, channelKey: "test" });
    await router.getOrCreate({ sessionKey: "other", projectKey: otherProject, channelKey: "test" });
    await gateway.setPermissionMode(input); await gateway.setPermissionMode({ ...input, sessionKey: "other", projectKey: otherProject });
    assert.deepEqual(await gateway.closeProjectSessions({ projectKey }), { sessionKeys: ["session"] });
    assert.equal(router.hasSession("session"), false); assert.equal(router.hasSession("other"), true);
    assert.equal(modes.get("session"), undefined); assert.equal(modes.get("other"), "bypassPermissions");
    await assert.rejects(gateway.clearPermissionMode({ sessionKey: "session" }), { code: "SESSION_BUSY" });
    await gateway.closeProjectSessions({ projectKey, resume: true });
    await gateway.prepareSession({ sessionKey: "session", projectKey, channelKey: "test" }); assert.equal(router.hasSession("session"), true);
  } finally { await gateway.disposeAsync(); await router.shutdown(); }
});

test("Gateway project close waits admitted single-session close and retains pause association", async () => {
  const gate = deferred(); const entered = deferred(); let projectCloses = 0;
  const gateway = new InProcessGateway({ hasActiveTurn: () => false, async close() { entered.resolve(); await gate.promise; },
    async closeProject() { projectCloses++; return []; }, resumeProject() {},
  } as any);
  await gateway.setPermissionMode(input); const sessionClose = gateway.closeSession({ sessionKey: "session" }); await entered.promise;
  const projectClose = gateway.closeProjectSessions({ projectKey });
  try {
    await flush(); assert.equal(projectCloses, 0); gate.resolve(); await sessionClose; await projectClose;
    await assert.rejects(gateway.clearPermissionMode({ sessionKey: "session" }), { code: "SESSION_BUSY" });
    await gateway.closeProjectSessions({ projectKey, resume: true }); await gateway.clearPermissionMode({ sessionKey: "session" });
  } finally { gate.resolve(); await sessionClose; await projectClose; await gateway.disposeAsync(); }
});
