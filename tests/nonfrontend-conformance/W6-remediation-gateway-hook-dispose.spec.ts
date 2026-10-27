import assert from "node:assert/strict";
import test from "node:test";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";

const marker = (invocationId: string) => ({ sessionKey: "session", invocationId, hookName: "original", hookEvent: "PostToolUse", timeoutMs: 10000, includeHookEvents: true });
const answer = (invocationId: string) => ({ sessionKey: "session", invocationId, output: { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "original context" } } });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function timers(t: test.TestContext) {
  const active = new Set<any>(); const callbacks: Array<() => void> = [];
  t.mock.method(globalThis, "setTimeout", (callback: () => void) => { const timer = { unref() {} }; active.add(timer); callbacks.push(callback); return timer as any; });
  t.mock.method(globalThis, "clearTimeout", (timer: any) => { active.delete(timer); });
  return { active, callbacks };
}

for (const asyncDispose of [false, true]) test(`Gateway disposal retires original pending and outcome hook timers, async=${asyncDispose}`, async t => {
  const clock = timers(t); const events: any[] = []; const gateway = new InProcessGateway({ activeTurnRunId: () => "run" } as any);
  t.mock.method(gateway as any, "emitForSession", (_session: string, event: any) => { events.push(event); });
  t.mock.method(gateway as any, "steerTurnWithAdmission", async () => ({ accepted: true } as any));
  gateway.registerAsyncHook(marker("delivered")); await gateway.submitAsyncHookResult(answer("delivered")); gateway.registerAsyncHook(marker("pending")); events.length = 0;
  assert.equal(clock.active.size, 2);
  if (asyncDispose) await gateway.disposeAsync(); else gateway.dispose();
  assert.equal(clock.active.size, 0, "dispose must release all owned hook timers");
  assert.equal((gateway as any).pendingAsyncHooks.size, 0); assert.equal((gateway as any).asyncHookOutcomes.size, 0);
  for (const callback of clock.callbacks) callback(); assert.deepEqual(events, []); assert.equal(clock.active.size, 0);
  gateway.registerAsyncHook(marker("late")); assert.equal(clock.active.size, 0); assert.equal((await gateway.submitAsyncHookResult(answer("late"))).status, "unknown"); await gateway.disposeAsync();
});

for (const fail of [false, true]) test(`Gateway async disposal drains admitted hook delivery without late state, fail=${fail}`, async t => {
  const clock = timers(t); const gate = deferred<void>(); const entered = deferred<void>(); const events: any[] = [];
  const gateway = new InProcessGateway({ activeTurnRunId: () => "run" } as any); const original = new Error("original hook delivery failure");
  t.mock.method(gateway as any, "emitForSession", (_session: string, event: any) => { events.push(event); });
  t.mock.method(gateway as any, "steerTurnWithAdmission", async () => { entered.resolve(); await gate.promise; if (fail) throw original; return { accepted: true } as any; });
  gateway.registerAsyncHook(marker("held")); const delivery = gateway.submitAsyncHookResult(answer("held")).then(value => value, error => error); await entered.promise;
  const closing = gateway.disposeAsync(); let closed = false; void closing.then(() => { closed = true; });
  try {
    await flush(); assert.equal(closed, false, "async owner must await admitted hook delivery settlement"); assert.equal(clock.active.size, 0); assert.equal(gateway.disposeAsync(), closing);
    gate.resolve(); const result = await delivery; if (fail) assert.equal(result, original); else assert.equal(result.status, "delivered"); await closing;
    assert.deepEqual(events, []); assert.equal(clock.active.size, 0); assert.equal((gateway as any).asyncHookOutcomes.size, 0);
  } finally { gate.resolve(); await delivery; await closing; }
});

test("Gateway original Router keeps current hook delivery, duplicate and expiry semantics", async t => {
  const clock = timers(t); const steers: any[] = [];
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => ({ sessionId: "session", abort() {},
    snapshot() { return { sessionId: "session", messages: [], usage: {}, status: "idle", permissionDenials: [] }; },
    steer(input: any) { steers.push(input); return { accepted: true }; },
  } as any) });
  await router.getOrCreate({ sessionKey: "session", channelKey: "api_server" }); router.beginTurn("session", "run"); const gateway = new InProcessGateway(router);
  try {
    gateway.registerAsyncHook(marker("current"));
    assert.deepEqual(await gateway.submitAsyncHookResult(answer("current")), { invocationId: "current", status: "delivered" });
    assert.deepEqual(await gateway.submitAsyncHookResult(answer("current")), { invocationId: "current", status: "duplicate" });
    assert.equal(steers.length, 1); assert.equal(steers[0].itemId, "async-hook:current"); assert.match(steers[0].message.content[0].text, /original context/);
    gateway.registerAsyncHook(marker("expired")); const pending = (gateway as any).pendingAsyncHooks.get("expired"); pending.expiresAt = 0;
    assert.equal((await gateway.submitAsyncHookResult(answer("expired"))).status, "expired"); assert.equal(steers.length, 1);
  } finally { await gateway.disposeAsync(); await router.shutdown(); assert.equal(clock.active.size, 0); }
});

test("Gateway disposal before deferred hook callback seals steer admission", async t => {
  const clock = timers(t); let steers = 0; const gateway = new InProcessGateway({ activeTurnRunId: () => "run" } as any);
  t.mock.method(gateway as any, "steerTurnWithAdmission", async () => { steers++; return { accepted: true } as any; });
  gateway.registerAsyncHook(marker("deferred")); const delivery = gateway.submitAsyncHookResult(answer("deferred")); const closing = gateway.disposeAsync();
  assert.equal((await delivery).status, "expired"); await closing; assert.equal(steers, 0); assert.equal(clock.active.size, 0);
});

test("Gateway admitted steer cannot enter Router after disposal during attachment preparation", async t => {
  const clock = timers(t); const gate = deferred<void>(); const entered = deferred<void>(); let steers = 0;
  const gateway = new InProcessGateway({ activeTurnRunId: () => "run", steer() { steers++; return { accepted: true }; } } as any);
  t.mock.method(gateway as any, "prepareAttachmentTurn", async () => { entered.resolve(); await gate.promise; return { agentInput: { type: "text", text: "original" }, allowedReadFiles: [] }; });
  gateway.registerAsyncHook(marker("preparing")); const delivery = gateway.submitAsyncHookResult(answer("preparing")); await entered.promise; const closing = gateway.disposeAsync();
  try { gate.resolve(); assert.equal((await delivery).status, "expired"); await closing; assert.equal(steers, 0); assert.equal(clock.active.size, 0); }
  finally { gate.resolve(); await delivery; await closing; }
});

test("Gateway reentrant disposal observes already inventoried hook delivery", async t => {
  const clock = timers(t); const gate = deferred<void>(); const entered = deferred<void>(); let closing!: Promise<void>;
  const gateway = new InProcessGateway({ activeTurnRunId: () => "run" } as any);
  t.mock.method(gateway as any, "steerTurnWithAdmission", async () => { closing = gateway.disposeAsync(); entered.resolve(); await gate.promise; return { accepted: true } as any; });
  gateway.registerAsyncHook(marker("reentrant")); const delivery = gateway.submitAsyncHookResult(answer("reentrant")); await entered.promise;
  let closed = false; void closing.then(() => { closed = true; });
  try { await flush(); assert.equal(closed, false); assert.equal(closing, gateway.disposeAsync()); gate.resolve(); assert.equal((await delivery).status, "delivered"); await closing; assert.equal(clock.active.size, 0); }
  finally { gate.resolve(); await delivery; await closing; }
});

for (const phase of ["deferred", "preparation"]) test(`Gateway hook expiry before ${phase} completion refuses Router admission`, async t => {
  const clock = timers(t); const gate = deferred<void>(); const entered = deferred<void>(); let steers = 0; const events: any[] = [];
  const gateway = new InProcessGateway({ activeTurnRunId: () => "run", steer() { steers++; return { accepted: true }; } } as any);
  t.mock.method(gateway as any, "emitForSession", (_session: string, event: any) => { events.push(event); });
  t.mock.method(gateway as any, "prepareAttachmentTurn", async () => { if (phase === "preparation") { entered.resolve(); await gate.promise; } return { agentInput: { type: "text", text: "original" }, allowedReadFiles: [] }; });
  gateway.registerAsyncHook(marker("deadline")); const pending = (gateway as any).pendingAsyncHooks.get("deadline");
  const delivery = gateway.submitAsyncHookResult(answer("deadline")); if (phase === "preparation") await entered.promise;
  pending.expiresAt = 0; (gateway as any).expireAsyncHook(pending);
  try { gate.resolve(); assert.equal((await delivery).status, "expired"); assert.equal(steers, 0); assert.deepEqual(events.map(event => event.status), ["expired"]); }
  finally { gate.resolve(); await delivery; await gateway.disposeAsync(); assert.equal(clock.active.size, 0); }
});
