import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { RuntimeEntityStore, type EntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";

test("production telemetry observer lifecycle reaches the selected shared sink and original entity query", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "telemetry-entities-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: local/test }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n");
  let downstream = 0;
  const store = new RuntimeEntityStore(1024, { emit() { downstream++; throw new Error("controlled observational sink failure"); } });
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, entityStore: store });
  try {
    let calls = 0, disposed = 0;
    const registration = local.telemetryObservers.register("w6-observer", { observe() { calls++; }, dispose() { disposed++; } });
    local.telemetryObservers.observe({ type: "track", eventName: "feature_used", properties: { module: "w6" }, context: { sessionId: "actual-session" } });
    assert.equal(calls, 1);
    const scope = { projectId: root, sessionId: "$project", sourceId: "runtime-live", entityType: "telemetry.observer" };
    const first = await local.gateway.entitiesQuery!(scope);
    const own = first.records.filter(record => (record.data.entityChange as EntityChange).entity.id === "w6-observer:1");
    assert.equal(own.length, 1);
    assert.equal(own[0].name, "telemetry.observer");
    assert.equal((own[0].data.entityChange as EntityChange).action, "register");
    assert.equal(first.durability, "memory");
    assert.equal(first.completeness, "incomplete");
    assert.ok(first.reasons.includes("downstream_failed"));
    const before = downstream;
    assert.deepEqual((await local.gateway.entitiesQuery!(scope)).records, first.records);
    assert.equal(downstream, before, "query does not emit or persist another lifecycle fact");
    const closing = registration.dispose(); assert.equal(registration.dispose(), closing); await closing;
    const final = await local.gateway.entitiesQuery!(scope);
    assert.deepEqual(final.records.map(record => (record.data.entityChange as EntityChange).action), ["register", "dispose"]);
    assert.equal(new Set(final.records.map(record => record.eventId)).size, 2);
    assert.equal(disposed, 1);
    local.telemetryObservers.observe({ type: "track", eventName: "feature_used", properties: {}, context: {} }); assert.equal(calls, 1);
  } finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
});
