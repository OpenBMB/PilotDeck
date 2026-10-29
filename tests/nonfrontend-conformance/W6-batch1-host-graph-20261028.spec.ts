import assert from "node:assert/strict";
import test from "node:test";
import { assembleModules, type ModuleAssemblyDefinition, type ModuleAssemblyRecord } from "../../src/composition/moduleAssembly.js";

type Value = { id: string; disposeCount: number };
const record = (instanceId: string, provides: ModuleAssemblyRecord["provides"], requires: ModuleAssemblyRecord["requires"] = [],
  requiredCapabilities: ModuleAssemblyRecord["requiredCapabilities"] = []): ModuleAssemblyRecord => ({
  moduleId: instanceId, instanceId, contract: "fixture.host", contractVersion: "1", implementationId: instanceId,
  scope: { kind: "project", id: "batch1-project" }, instancePolicy: "single", owner: "W6-host-graph-review",
  provides, requires, requiredCapabilities, optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
  state: [], lifecycle: { activate: "create", ready: "ready", stopAccepting: "stop", drain: "drain", dispose: "dispose", rollback: "rollback" },
  observation: { tracking: "incomplete", producer: "fixture", entities: [], queryScope: "fixture", gaps: "controlled host graph only" },
});
const port = (name: string, capabilities: string[] = []) => [{ port: name, version: "1", methods: ["read"], capabilities }];
const definition = (entry: ModuleAssemblyRecord, log: string[], fail = false): ModuleAssemblyDefinition<Value> => ({
  record: entry,
  create: async dependencies => {
    log.push(`create:${entry.instanceId}:${[...dependencies.keys()].join(",")}`);
    if (fail) throw new Error("selected activation failed");
    return { value: { id: entry.instanceId, disposeCount: 0 }, activate() { log.push(`activate:${entry.instanceId}`); },
      ready() { log.push(`ready:${entry.instanceId}`); }, stopAccepting() { log.push(`stop:${entry.instanceId}`); },
      drain() { log.push(`drain:${entry.instanceId}`); }, dispose() { log.push(`dispose:${entry.instanceId}`); } };
  },
});

test("W6 host graph binds scope, provided port, required dependency and capability before creation", async () => {
  const log: string[] = [];
  const provider = record("provider", port("resource", ["selected-capability"]));
  const consumer = record("consumer", port("consumer"), [{ providerId: "provider", port: "resource", version: "1", methods: ["read"] }],
    [{ providerId: "provider", port: "resource", capability: "selected-capability" }]);
  const assembly = await assembleModules([definition(consumer, log), definition(provider, log)]);
  try {
    assert.deepEqual(assembly.records.map(item => item.instanceId), ["provider", "consumer"]);
    assert.equal(log[0], "create:provider:");
    assert.equal(log[3], "create:consumer:provider");
  } finally { await assembly.dispose(); }
});

test("W6 host graph rejects missing version and capability before any factory effect", async () => {
  for (const bad of [
    record("consumer", port("consumer"), [{ providerId: "provider", port: "resource", version: "2", methods: ["read"] }]),
    record("consumer", port("consumer"), [], [{ providerId: "provider", port: "resource", capability: "missing" }]),
  ]) {
    const log: string[] = [];
    await assert.rejects(assembleModules([definition(record("provider", port("resource", ["selected-capability"])), log), definition(bad, log)]), /Unsatisfied module dependency|Missing required or safety capability/);
    assert.deepEqual(log, []);
  }
});

test("W6 host graph rejects a dependency cycle before factory effect", async () => {
  const log: string[] = [];
  const a = record("a", port("a"), [{ providerId: "b", port: "b", version: "1", methods: ["read"] }]);
  const b = record("b", port("b"), [{ providerId: "a", port: "a", version: "1", methods: ["read"] }]);
  await assert.rejects(assembleModules([definition(a, log), definition(b, log)]), /Cyclic module dependency/);
  assert.deepEqual(log, []);
});

test("W6 host graph rolls back partial acquisition in reverse and retains the original activation failure", async () => {
  const log: string[] = [];
  const provider = record("provider", port("resource"));
  const consumer = record("consumer", port("consumer"), [{ providerId: "provider", port: "resource", version: "1", methods: ["read"] }]);
  await assert.rejects(assembleModules([definition(provider, log), definition(consumer, log, true)]), /selected activation failed/);
  assert.deepEqual(log, ["create:provider:", "activate:provider", "ready:provider", "create:consumer:provider", "stop:provider", "drain:provider", "dispose:provider"]);
});
