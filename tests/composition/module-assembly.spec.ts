import assert from "node:assert/strict";
import test from "node:test";
import { assembleModules, validateModuleAssembly, type ModuleAssemblyDefinition, type ModuleAssemblyRecord } from "../../src/composition/moduleAssembly.js";

function record(instanceId: string, changes: Partial<ModuleAssemblyRecord> = {}): ModuleAssemblyRecord {
  return {
    moduleId: instanceId, instanceId, contract: "fixture", contractVersion: "1", implementationId: "fixture",
    scope: { kind: "session", id: "s" }, instancePolicy: "single", owner: instanceId,
    provides: [{ port: "fixture", version: "1", methods: ["run"], capabilities: ["isolated"] }],
    requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], state: [],
    lifecycle: { activate: "create", ready: "ready", stopAccepting: "stop", drain: "await work", dispose: "release", rollback: "reverse release" },
    observation: { tracking: "incomplete", producer: "fixture", entities: [], queryScope: "session", gaps: "fixture has no sink" },
    ...changes,
  };
}

const dependency = { providerId: "provider", port: "fixture", version: "1", methods: ["run"] };

test("module assembly validates every selection before any create and orders dependencies", async () => {
  const events: string[] = [];
  const definition = (entry: ModuleAssemblyRecord): ModuleAssemblyDefinition<string> => ({
    record: entry,
    create(dependencies) {
      events.push(`create:${entry.instanceId}`);
      if (entry.instanceId === "consumer") assert.equal(dependencies.get("provider"), "provider");
      return {
        value: entry.instanceId,
        activate() { events.push(`activate:${entry.instanceId}`); },
        ready() { events.push(`ready:${entry.instanceId}`); },
        stopAccepting() { events.push(`stop:${entry.instanceId}`); },
        drain() { events.push(`drain:${entry.instanceId}`); },
        dispose() { events.push(`dispose:${entry.instanceId}`); },
      };
    },
  });
  const consumer = definition(record("consumer", { requires: [dependency] }));
  await assert.rejects(assembleModules([consumer]), /Unsatisfied module dependency/);
  assert.deepEqual(events, []);
  const assembly = await assembleModules([consumer, definition(record("provider"))]);
  assert.deepEqual(events, ["create:provider", "activate:provider", "ready:provider", "create:consumer", "activate:consumer", "ready:consumer"]);
  await assembly.dispose();
  await assembly.dispose();
  assert.deepEqual(events.slice(6), ["stop:consumer", "stop:provider", "drain:consumer", "dispose:consumer", "drain:provider", "dispose:provider"]);
});

for (const [label, records] of [
  ["contract identity", [record("a", { contractVersion: "" })]],
  ["duplicate instance", [record("a"), record("a")]],
  ["single instance", [record("a"), record("b", { moduleId: "a" })]],
  ["version", [record("provider"), record("a", { requires: [{ ...dependency, version: "2" }] })]],
  ["method", [record("provider"), record("a", { requires: [{ ...dependency, methods: ["missing"] }] })]],
  ["required capability", [record("a", { requiredCapabilities: [{ providerId: "missing", port: "fixture", capability: "required" }] })]],
  ["safety capability", [record("a", { safetyCapabilities: [{ providerId: "missing", port: "fixture", capability: "isolation" }], alternatives: ["host"] })]],
  ["optional default", [record("a", { optionalCapabilities: [{ providerId: "missing", port: "fixture", capability: "optional", defaultBehavior: "" }] })]],
  ["cycle", [record("provider", { requires: [{ ...dependency, providerId: "a" }] }), record("a", { requires: [dependency] })]],
  ["owner", [record("a", { state: [{ entity: "session", field: "history", kind: "authority", source: "transcript", revision: "sequence", persistenceOwner: "session" }] }), record("b", { state: [{ entity: "session", field: "history", kind: "authority", source: "other", revision: "sequence", persistenceOwner: "b" }] })]],
] as const) {
  test(`module assembly rejects invalid ${label}`, () => {
    assert.throws(() => validateModuleAssembly(records));
  });
}

test("optional missing capabilities retain their explicit default and parallel scopes remain independent", () => {
  const records = [record("a", { instancePolicy: "parallel", optionalCapabilities: [{ providerId: "absent", port: "optional", capability: "observe", defaultBehavior: "report tracking incomplete" }] }), record("b", { moduleId: "a", instancePolicy: "parallel" })];
  assert.equal(validateModuleAssembly(records).length, 2);
});

test("module assembly rollback awaits reverse drains and preserves primary plus cleanup errors", async () => {
  const primary = new Error("ready failed");
  const cleanup = new Error("release failed");
  const events: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const definitions = ["provider", "consumer"].map((id): ModuleAssemblyDefinition<string> => ({
    record: record(id, id === "consumer" ? { requires: [dependency] } : {}),
    create: () => ({
      value: id, activate() {}, ready() { if (id === "consumer") throw primary; },
      stopAccepting() { events.push(`stop:${id}`); },
      async drain() { events.push(`drain:${id}`); if (id === "consumer") await pending; },
      dispose() { events.push(`dispose:${id}`); if (id === "consumer") throw cleanup; },
    }),
  }));
  const outcome = assembleModules(definitions).catch((error: unknown) => error);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ["stop:consumer", "stop:provider", "drain:consumer"]);
  release();
  const error = await outcome;
  assert.ok(error instanceof AggregateError);
  assert.equal(error.cause, primary);
  assert.equal(error.errors[0], primary);
  assert.deepEqual((error.errors[1] as AggregateError).errors, [cleanup]);
  assert.deepEqual(events.slice(3), ["dispose:consumer", "drain:provider", "dispose:provider"]);
});

test("module assembly freezes validated selections and exposes only declared dependencies", async () => {
  const providerRecord = record("provider");
  const consumerRecord = record("consumer", { requires: [dependency] });
  const definitions = [providerRecord, record("unrelated"), consumerRecord].map((entry): ModuleAssemblyDefinition<string> => ({
    record: entry,
    create(dependencies) {
      if (entry.instanceId === "provider") {
        (consumerRecord.requires as Array<typeof dependency>).length = 0;
        (providerRecord.provides[0]!.methods as string[]).push("late");
      }
      if (entry.instanceId === "consumer") assert.deepEqual([...dependencies.keys()], ["provider"]);
      return { value: entry.instanceId, activate() {}, ready() {}, stopAccepting() {}, drain() {}, dispose() {} };
    },
  }));
  const assembly = await assembleModules(definitions);
  try {
    assert.equal(assembly.records.find((entry) => entry.instanceId === "consumer")!.requires.length, 1);
    assert.deepEqual(assembly.records[0]!.provides[0]!.methods, ["run"]);
    assert.throws(() => (assembly.records[0]!.provides[0]!.methods as string[]).push("mutation"), TypeError);
  } finally { await assembly.dispose(); }
});
