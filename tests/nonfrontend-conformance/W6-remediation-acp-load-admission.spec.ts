import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const input = (sessionId = "saved") => ({ sessionId, cwd: "/project", mcpServers: [] });

test("W6 ACP concurrent load reserves original session before owner entry while independent session stays usable", { timeout: 10000 }, async () => {
  const entered = gate(), release = gate();
  const loads: string[] = [], closed: string[] = [], updates: string[] = [];
  const adapter = new AcpGatewayAdapter({ projectKey: "/project",
    async prepareSession(request) { return request; },
    async loadSession(request) {
      loads.push(request.sessionKey);
      if (request.sessionKey === "saved") { entered.resolve(); await release.promise; }
      return { sessionKey: request.sessionKey, messages: [{ role: "user", content: [{ type: "text", text: "saved history" }] }] };
    },
    async sendUpdate(request) { updates.push(request.sessionId); },
    gateway: {
      async newSession() { return { sessionKey: "unused" }; },
      async closeSession(request) { closed.push(request.sessionKey); },
      async *submitTurn() { assert.fail("loading must not submit effects"); },
    },
  });
  adapter.initialize({ protocolVersion: 1 });
  const first = adapter.loadSession(input());
  // Observe both immediate and held-owner overlap; always drain the loser if broken.
  const immediate = adapter.loadSession(input()).then(value => ({ value }), error => ({ error }));
  await entered.promise;
  try {
    await adapter.loadSession(input("other"));
    assert.deepEqual(loads, ["saved", "other"]);
    assert.deepEqual(updates, ["other"]);
    const loser = await immediate;
    assert.ok("error" in loser); assert.equal(loser.error.code, "SESSION_BUSY");
    await assert.rejects(adapter.loadSession(input()), { code: "SESSION_BUSY" });
    release.resolve(); await first;
    assert.deepEqual(updates, ["other", "saved"]);
    await assert.rejects(adapter.loadSession(input()), { code: "SESSION_BUSY" });
  } finally { release.resolve(); await Promise.allSettled([first, immediate]); await adapter.dispose(); }
  assert.deepEqual(closed.sort(), ["other", "saved"]);
});

test("W6 ACP failed load releases admission for explicit retry without replaying failed history", { timeout: 10000 }, async () => {
  const entered = gate(), release = gate(); const original = new Error("original owner load failed");
  let loads = 0, updates = 0, closes = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project",
    async prepareSession(request) { return request; },
    async loadSession(request) {
      loads++; if (loads === 1) { entered.resolve(); await release.promise; throw original; }
      return { sessionKey: request.sessionKey, messages: [] };
    },
    async sendUpdate() { updates++; },
    gateway: {
      async newSession() { return { sessionKey: "unused" }; }, async closeSession() { closes++; },
      async *submitTurn() { assert.fail("no effects during load retry"); },
    },
  });
  adapter.initialize({ protocolVersion: 1 });
  const first = adapter.loadSession(input()).catch(error => error);
  await entered.promise;
  try {
    await assert.rejects(adapter.loadSession(input()), { code: "SESSION_BUSY" });
    release.resolve(); assert.equal(await first, original);
    assert.deepEqual(await adapter.loadSession(input()), {});
    assert.equal(loads, 2); assert.equal(updates, 0); assert.equal(closes, 0);
  } finally { release.resolve(); await first; await adapter.dispose(); }
  assert.equal(closes, 1);
});

test("W6 ACP dispose during admitted load waits exact rollback close and retains refused cleanup", { timeout: 10000 }, async () => {
  for (const rejectClose of [false, true]) {
    const entered = gate(), release = gate(), closing = gate(), releaseClose = gate();
    const cleanup = new Error("original loaded session close failed");
    let updates = 0, closes = 0, disposed = false;
    const adapter = new AcpGatewayAdapter({ projectKey: "/project",
      async prepareSession(request) { return request; },
      async loadSession(request) { entered.resolve(); await release.promise; return { sessionKey: request.sessionKey, messages: [] }; },
      async sendUpdate() { updates++; },
      gateway: {
        async newSession() { return { sessionKey: "unused" }; },
        async closeSession(request) { assert.equal(request.sessionKey, "saved"); closes++; closing.resolve(); await releaseClose.promise; if (rejectClose) throw cleanup; },
        async *submitTurn() { assert.fail("closed load must not execute effects"); },
      },
    });
    adapter.initialize({ protocolVersion: 1 });
    const loading = adapter.loadSession(input()).catch(error => error); await entered.promise;
    const disposal = adapter.dispose(); assert.equal(adapter.dispose(), disposal);
    const outcome = disposal.then(() => { disposed = true; return undefined; }, error => { disposed = true; return error; });
    try {
      await assert.rejects(adapter.loadSession(input("late")), { code: "INVALID_STATE" });
      assert.equal(disposed, false); release.resolve(); await closing.promise; assert.equal(disposed, false);
      releaseClose.resolve(); const loadError = await loading, disposeError = await outcome;
      if (rejectClose) {
        assert.equal(loadError.code, "result_unknown");
        assert.equal(loadError.cause.errors[0].code, "INVALID_STATE");
        assert.equal(loadError.cause.errors[1], cleanup);
      } else assert.equal(loadError.code, "INVALID_STATE");
      assert.equal(disposeError.code, "result_unknown");
      assert.ok(disposeError.cause.errors.includes(loadError));
      assert.equal(await adapter.dispose().catch(error => error), disposeError);
      assert.equal(updates, 0); assert.equal(closes, 1);
    } finally { release.resolve(); releaseClose.resolve(); await Promise.allSettled([loading, outcome]); }
  }
});
