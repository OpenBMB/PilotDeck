import assert from "node:assert/strict";
import test from "node:test";
import { GatewaySessionModelBundle } from "../../src/cli/GatewaySessionModelBundle.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(r => { resolve = r; }); return { promise, resolve }; };
const selection = { mode: "model" as const, provider: "local", model: "selected" };

for (const operation of ["set", "clear"] as const) test(`Gateway model ${operation} fences competing submit and mutations through write and runtime close`, async () => {
  const write = deferred(); const entered = deferred(); const close = deferred(); const closing = deferred();
  let saved: typeof selection | undefined = operation === "clear" ? selection : undefined;
  let writes = 0; let closes = 0; let created = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession() { created++; throw new Error("must not create model"); } });
  const bundle = new GatewaySessionModelBundle({ fallbackProjectKey: "/project", resolveProjectKey: async key => key,
    router: { hasActiveTurn: key => router.hasActiveTurn(key), async close() { closes++; closing.resolve(); await close.promise; } },
    selectionPort: {
      async read() { return saved; },
      async write(input) { writes++; entered.resolve(); await write.promise; saved = input.selection as typeof selection; },
      async clear() { writes++; entered.resolve(); await write.promise; saved = undefined; },
    },
    policy: { listCatalog: () => ({ items: [], router: { enabled: false, autoAvailable: false } }),
      normalizeSelection: value => value, restoreSelection: (_key, value) => value,
      validateSelection() {}, validateExplicit() {}, resolveDefault: () => ({ provider: "local", model: "default", source: "default" }) },
  });
  const gateway = new InProcessGateway(router, {
    sessionModelSet: input => bundle.sessionModelSet(input), sessionModelClear: input => bundle.sessionModelClear(input),
  });
  const input = { sessionKey: "original-session", projectKey: "/project" };
  const mutate = () => operation === "set" ? gateway.sessionModelSet({ ...input, selection }) : gateway.sessionModelClear(input);
  try {
    const pending = mutate(); await entered.promise;
    for (const phase of ["write", "close"]) {
      await assert.rejects(mutate(), { code: "SESSION_BUSY" });
      const events = []; for await (const event of gateway.submitTurn({ ...input, channelKey: "test", message: phase })) events.push(event);
      assert.equal(events.length, 1); assert.equal(events[0]?.type, "error");
      assert.equal((events[0] as { code?: string }).code, "replace_turn_pending");
      if (phase === "write") { write.resolve(); await closing.promise; }
    }
    assert.equal(created, 0); assert.equal(writes, 1); assert.equal(closes, 1);
    close.resolve(); await pending;
    await mutate(); assert.equal(writes, 2); assert.equal(closes, 2);
    assert.deepEqual(saved, operation === "set" ? selection : undefined);
  } finally { write.resolve(); close.resolve(); gateway.dispose(); await router.shutdown(); }
});

test("Gateway model failed runtime close propagates original error while saved preference remains queryable", async () => {
  const original = new Error("runtime close failed"); let saved; let writes = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => assert.fail("no model") });
  const bundle = new GatewaySessionModelBundle({ fallbackProjectKey: "/project", resolveProjectKey: async key => key,
    router: { hasActiveTurn: () => false, close: async () => { throw original; } },
    selectionPort: { read: async () => saved, write: async input => { writes++; saved = input.selection; }, clear: async () => { saved = undefined; } },
    policy: { listCatalog: () => ({ items: [], router: { enabled: false, autoAvailable: false } }),
      normalizeSelection: value => value, restoreSelection: (_key, value) => value,
      validateSelection() {}, validateExplicit() {}, resolveDefault: () => ({ provider: "local", model: "default", source: "default" }) },
  });
  const gateway = new InProcessGateway(router, { sessionModelSet: input => bundle.sessionModelSet(input) });
  const input = { sessionKey: "session", projectKey: "/project", selection };
  try {
    await assert.rejects(gateway.sessionModelSet(input), error => error === original);
    assert.deepEqual((await bundle.sessionModelGet(input)).saved, selection);
    await assert.rejects(gateway.sessionModelSet(input), error => error === original);
    assert.equal(writes, 2, "failed close releases only the outer mutation reservation; preference is not rolled back");
  } finally { gateway.dispose(); await router.shutdown(); }
});
