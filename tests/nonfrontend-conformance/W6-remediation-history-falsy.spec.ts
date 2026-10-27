import assert from "node:assert/strict";
import test from "node:test";
import { GatewaySessionHistoryBundle } from "../../src/cli/GatewaySessionHistoryBundle.js";

test("status history preserves falsy original rejection and combines it with cleanup failure", async () => {
  for (const original of [undefined, null, false, 0, ""]) for (const cleanupFails of [false, true]) {
    const cleanup = new Error("cleanup failed"); let disposed = 0;
    const bundle = new GatewaySessionHistoryBundle({ fallbackProjectRoot: "/project", pilotHome: "/local",
      sessionCatalog: { async list() { return []; } }, now: () => new Date(), transactionOwner: { instanceId: "fixture", pid: 1 },
      providers: { createStorage() { return { async restore() { throw original; },
        transcript: { async recordAgentStatusMessage() { assert.fail("restore failed"); } },
        async dispose() { disposed++; if (cleanupFails) throw cleanup; } }; } } });
    let rejected = false; let failure: unknown;
    try { await bundle.recordAgentStatusMessage({ sessionKey: "session", turnId: "turn", status: { event: "working", kind: "status", text: "Working" } }); }
    catch (error) { rejected = true; failure = error; }
    assert.equal(rejected, true); assert.equal(disposed, 1);
    if (cleanupFails) { assert.ok(failure instanceof AggregateError); assert.deepEqual(failure.errors, [original, cleanup]); }
    else assert.equal(failure, original);
  }
});
