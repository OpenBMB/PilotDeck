import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSession } from "../../src/agent/session/AgentSession.js";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const flushed = () => new Promise<void>(resolve => setImmediate(resolve));
function handle(key: string, disposed: string[]) {
  return new AgentHandle({ sessionId: key, abort() {}, snapshot() {
    return { sessionId: key, messages: [], usage: {}, status: "idle", permissionDenials: [] };
  } } as unknown as AgentSession, { onDispose() { disposed.push(key); } });
}

test("W6 Gateway close waits original rejected creation and releases admission for explicit retry", { timeout: 10000 }, async () => {
  const entered = gate(), release = gate(); const original = new Error("original session creation refused");
  const disposed: string[] = []; let attempts = 0, settled = false;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, async createSession(context) {
    attempts++; if (attempts === 1) { entered.resolve(); await release.promise; throw original; }
    return handle(context.sessionKey, disposed);
  } });
  const gateway = new InProcessGateway(router);
  const preparing = gateway.prepareSession({ sessionKey: "saved", channelKey: "test" }).catch(error => error);
  await entered.promise;
  const closing = gateway.closeSession({ sessionKey: "saved" });
  assert.equal(gateway.closeSession({ sessionKey: "saved" }), closing);
  void closing.then(() => { settled = true; });
  try {
    await flushed(); assert.equal(settled, false); release.resolve();
    assert.equal(await preparing, original); await closing;
    assert.equal(router.hasSession("saved"), false); assert.deepEqual(disposed, []);
    await gateway.prepareSession({ sessionKey: "saved", channelKey: "test" });
    await gateway.closeSession({ sessionKey: "saved" });
    assert.deepEqual(disposed, ["saved"]); assert.equal(attempts, 2);
  } finally { release.resolve(); await preparing; await closing; await gateway.disposeAsync(); await router.shutdown(); }
});

test("W6 Gateway close captures admitted identity before deferred creation drain and retains unrelated session", { timeout: 10000 }, async () => {
  const entered = gate(), release = gate(); const original = new Error("original saved creation refused");
  const disposed: string[] = []; let savedAttempts = 0, settled = false;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, async createSession(context) {
    if (context.sessionKey === "saved" && ++savedAttempts === 1) { entered.resolve(); await release.promise; throw original; }
    return handle(context.sessionKey, disposed);
  } });
  const gateway = new InProcessGateway(router);
  await gateway.prepareSession({ sessionKey: "other", channelKey: "test" });
  const preparing = gateway.prepareSession({ sessionKey: "saved", channelKey: "test" }).catch(error => error);
  await entered.promise;
  const request = { sessionKey: "saved", reason: "original_close" };
  const closing = gateway.closeSession(request); request.sessionKey = "other"; request.reason = "redirected_close";
  void closing.then(() => { settled = true; });
  try {
    await flushed(); assert.equal(settled, false);
    assert.equal(router.hasSession("other"), true); assert.deepEqual(disposed, []);
    release.resolve(); assert.equal(await preparing, original); await closing;
    assert.equal(router.hasSession("other"), true); assert.equal(router.hasSession("saved"), false);
    await gateway.prepareSession({ sessionKey: "saved", channelKey: "test" });
    const nextClose = gateway.closeSession({ sessionKey: "saved" }); assert.notEqual(nextClose, closing); await nextClose;
    assert.equal(router.hasSession("saved"), false); assert.equal(router.hasSession("other"), true);
    assert.deepEqual(disposed, ["saved"]);
  } finally { release.resolve(); await preparing; await closing; await gateway.disposeAsync(); await router.shutdown(); }
});
