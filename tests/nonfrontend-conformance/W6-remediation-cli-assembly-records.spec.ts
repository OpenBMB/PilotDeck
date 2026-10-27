import assert from "node:assert/strict";
import test from "node:test";
import { projectModelAssemblyRecords } from "../../src/cli/ProjectModelRuntimeBundle.js";
import { sessionExecutionAssemblyRecords } from "../../src/cli/ProjectRuntimeResourcesBundle.js";
import type { PilotConfigSnapshot } from "../../src/pilot/index.js";
import type { SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";

test("W6 CLI model factory manifest retains domain identity and explicit project scope without calling factory", () => {
  let calls = 0;
  const snapshot = {} as PilotConfigSnapshot;
  const records = projectModelAssemblyRecords({
    snapshot, modelInvocationProviderFactory: () => { calls++; throw new Error("must not create"); },
  }, "original-project-generation");
  assert.equal(calls, 0);
  assert.deepEqual(records.map(record => [record.moduleId, record.instanceId, record.implementationId]), [
    ["M12", "model:registry", "ModelInvocationProviderRegistry"],
    ["M12", "model:provider-factory", "caller-supplied:ModelInvocationProviderFactory"],
  ]);
  for (const record of records) {
    assert.deepEqual(record.scope, { kind: "project", id: "original-project-generation" });
    assert.equal(record.instancePolicy, "parallel");
    assert.equal(record.contractVersion, "1");
    assert.equal(Object.isFrozen(record.provides), true);
    assert.deepEqual(record.requires, []);
  }
  assert.equal(records[0].provides[0].port, "model-registry");
  assert.ok(records[0].provides[0].methods.includes("acquire"));
  assert.deepEqual(records[1].provides, [{ port: "model-factory", version: "1", methods: ["call"], capabilities: [] }]);
  assert.equal(records[0].state[0].kind, "authority");
  assert.equal(records[1].state[0].kind, "ephemeral");
  assert.equal(records[1].observation.tracking, "incomplete");
});

test("W6 CLI execution manifest binds exact provider and lease dependencies without invoking provider", () => {
  const calls: string[] = [];
  const provider: SessionExecutionProvider = {
    id: "original-selected-provider", contractVersion: 1,
    async probe() { calls.push("probe"); return { ready: true, providerId: this.id }; },
    async createSession() { calls.push("create"); throw new Error("must not create"); },
    async dispose() { calls.push("dispose"); },
  };
  const records = sessionExecutionAssemblyRecords(provider, "original-session", 7,
    { filesystemIsolation: true, processIsolation: false }, ["filesystemIsolation"]);
  assert.deepEqual(calls, []);
  assert.deepEqual(records.map(record => [record.moduleId, record.implementationId]), [
    ["session-execution-provider", provider.id], ["session-execution-lease", "SessionExecutionLease"],
  ]);
  for (const record of records) {
    assert.deepEqual(record.scope, { kind: "session", id: JSON.stringify(["original-session", 7]) });
    assert.equal(record.instancePolicy, "single");
    assert.equal(record.observation.tracking, "incomplete");
  }
  assert.deepEqual(records[0].provides, [{
    port: "session-execution", version: "1", methods: ["probe", "createSession", "dispose"],
    capabilities: ["filesystemIsolation"],
  }]);
  assert.deepEqual(records[1].requires, [{
    providerId: "provider", port: "session-execution", version: "1", methods: ["createSession"],
  }]);
  assert.deepEqual(records[1].safetyCapabilities, [{
    providerId: "provider", port: "session-execution", capability: "filesystemIsolation",
  }]);
  assert.deepEqual(records[0].optionalCapabilities.map(capability => capability.capability), ["forkSession", "deleteSessionStorage"]);
  assert.ok(records[0].optionalCapabilities.every(capability => capability.defaultBehavior.includes("provider_unavailable")));
  assert.deepEqual(records[0].alternatives, []);
  assert.throws(() => sessionExecutionAssemblyRecords(provider, "original-session", 7, {}, ["filesystemIsolation"]), /Missing required or safety capability/);
  assert.deepEqual(calls, []);
});
