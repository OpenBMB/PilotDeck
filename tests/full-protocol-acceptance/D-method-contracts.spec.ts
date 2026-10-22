import "../tool/D-protocol-remediation.spec.js";
import "../tool/D-phase2-execution-tracking.spec.js";
import "../tool/unavailable-tool.spec.js";
import "../tool/validation-error.spec.js";

import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { SessionExecutionTracking } from "../../src/sandbox/SessionExecutionTracking.js";

test("D-C12 eviction is a bounded history gap without inventing a missing producer event or retry", async () => {
  const original = new Error("provider outcome unknown");
  let creates = 0;
  const store = new RuntimeEntityStore(1);
  const tracking = new SessionExecutionTracking(store);
  const provider = { id: "D-eviction", contractVersion: 1 as const,
    probe: async () => ({ ready: true, providerId: "D-eviction" }),
    createSession: async () => { creates++; throw original; }, dispose: async () => {} };
  await assert.rejects(tracking.wrap(provider).createSession({ sessionKey: "D-eviction-session", sandboxKey: "D-eviction-key", generation: 1,
    storage: { workspace: "/unused", home: "/unused", temp: "/unused" }, policy: { network: "deny" } }), error => error === original);
  const generic = store.query({ sessionId: "D-eviction-session" });
  const legacy = tracking.query("D-eviction-session");
  assert.equal(creates, 1);
  assert.equal(generic.completeness, "incomplete");
  assert.deepEqual(legacy.reasons, generic.reasons);
  assert.ok(generic.reasons.includes("buffer_overflow"));
  assert.equal(generic.reasons.includes("sequence_gap"), false, "both producer records arrived; eviction is not transport loss");
  assert.deepEqual(legacy.records.map(row => row.phase), ["result_unknown"]);
});
