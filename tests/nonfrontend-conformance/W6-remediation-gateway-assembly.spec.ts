import assert from "node:assert/strict";
import test from "node:test";
import { createLocalGateway, localGatewayAssemblyRecords } from "../../src/cli/createLocalGateway.js";
import { validateModuleAssembly } from "../../src/composition/moduleAssembly.js";
import type { RunRegistryPort } from "../../src/gateway/run/RunRegistry.js";

test("W6 native Gateway assembly retains domain implementation scope and exact reader dependencies", () => {
  const first = localGatewayAssemblyRecords({ projectRoot: "/original-project", pilotHome: "/original-home" });
  assert.deepEqual(first.map(record => [record.moduleId, record.instanceId, record.contract, record.implementationId]), [
    ["M19", "gateway:entity-store", "host.runtime-entity-store", "RuntimeEntityStore"],
    ["M21.c:registry", "gateway:run-registry", "host.run-registry", "FileRunRegistry"],
    ["M21.b", "gateway:client", "host.gateway", "InProcessGateway"],
  ]);
  for (const record of first) {
    assert.equal(record.contractVersion, "1");
    assert.deepEqual(record.scope, { kind: "process", id: JSON.stringify(["/original-home", "/original-project"]) });
    assert.equal(record.instancePolicy, "parallel");
    assert.equal(record.owner, "createLocalGateway");
    assert.equal(record.observation.tracking, "incomplete");
    assert.ok(Object.isFrozen(record));
    assert.ok(Object.isFrozen(record.scope));
    assert.ok(Object.isFrozen(record.provides[0].methods));
    assert.ok(Object.isFrozen(record.lifecycle));
  }
  assert.deepEqual(first[0].provides, [{ port: "entity-observation", version: "1", methods: ["emit", "flush", "query"], capabilities: ["process-local-query"] }]);
  const registryMethods = ["accept", "append", "get", "events", "markOrphansInterrupted"];
  assert.deepEqual(first[1].provides, [{ port: "run-registry", version: "1", methods: registryMethods, capabilities: [] }]);
  assert.deepEqual(first[2].provides, [
    { port: "gateway-run-reader", version: "1", methods: ["runGet", "runEvents", "runReattach"], capabilities: ["scoped-run-events", "explicit-gap"] },
    { port: "CronAgentGatewayPort", version: "1", methods: ["submitTurn", "abortTurn", "closeSession"], capabilities: [] },
    { port: "AlwaysOnAgentGatewayPort", version: "1", methods: ["submitTurn", "abortTurn", "closeSession"], capabilities: [] },
  ]);
  assert.deepEqual(first[2].requires, [
    { providerId: "gateway:entity-store", port: "entity-observation", version: "1", methods: ["query"] },
    { providerId: "gateway:run-registry", port: "run-registry", version: "1", methods: registryMethods },
  ]);
  assert.deepEqual(first[2].state.map(state => [state.kind, state.persistenceOwner]), [
    ["ephemeral", "none; business facts remain with Host Transcript"],
  ]);
  const second = localGatewayAssemblyRecords({ projectRoot: "/other-project", pilotHome: "/original-home" });
  assert.notEqual(second[2].scope.id, first[2].scope.id);
  assert.deepEqual(second.map(record => record.moduleId), first.map(record => record.moduleId));
});

test("W6 native Gateway assembly rejects incompatible dependency graph copies without mutating original records", () => {
  const records = localGatewayAssemblyRecords({ projectRoot: "/original-project", pilotHome: "/original-home" });
  const before = JSON.stringify(records);
  assert.throws(() => validateModuleAssembly(records.filter(record => record.instanceId !== "gateway:run-registry")), /Unsatisfied module dependency/);
  assert.throws(() => validateModuleAssembly(records.map(record => record.instanceId === "gateway:run-registry"
    ? { ...record, provides: record.provides.map(port => ({ ...port, version: "incompatible-version" })) } : record)), /Unsatisfied module dependency/);
  assert.throws(() => validateModuleAssembly(records.map(record => record.instanceId === "gateway:run-registry"
    ? { ...record, provides: record.provides.map(port => ({ ...port, methods: port.methods.filter(method => method !== "append") })) } : record)), /Unsatisfied module dependency/);
  assert.throws(() => validateModuleAssembly(records.map(record => record.instanceId === "gateway:entity-store"
    ? { ...record, requires: [{ providerId: "gateway:client", port: "gateway-run-reader", version: "1", methods: ["runGet"] }] } : record)), /Cyclic module dependency/);
  assert.throws(() => validateModuleAssembly(records.map(record => record.instanceId === "gateway:client"
    ? { ...record, requiredCapabilities: [{ providerId: "gateway:entity-store", port: "entity-observation", capability: "unreported" }] } : record)), /Missing required or safety capability/);
  assert.equal(JSON.stringify(records), before);
  assert.deepEqual(validateModuleAssembly(records), records);
});

test("W6 every missing selected Registry method rejects native Gateway before provider acquisition", () => {
  for (const missing of ["accept", "append", "get", "events", "markOrphansInterrupted"] as const) {
    let calls = 0, acquired = 0;
    const unused = async (): Promise<never> => { calls++; throw new Error("must not call Registry"); };
    const registry = { accept: unused, append: unused, get: unused, events: unused, markOrphansInterrupted: unused };
    const invalid = { ...registry, [missing]: undefined } as unknown as RunRegistryPort;
    assert.throws(() => createLocalGateway({
      projectRoot: "/must-not-acquire", pilotHome: "/must-not-acquire", runRegistry: invalid,
      __testModelInvocationProviderFactory() { acquired++; throw new Error("must not acquire model"); },
      __testExecutionWorldBundleFactory() { acquired++; throw new Error("must not acquire execution world"); },
    }), new RegExp("Selected RunRegistryPort is missing " + missing));
    assert.equal(calls, 0);
    assert.equal(acquired, 0);
  }
});
