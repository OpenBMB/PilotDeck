import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { ProjectAutomationBundle } from "../../src/cli/ProjectAutomationBundle.js";
import { combineModuleAssemblyAssociations, validateModuleAssemblyAssociation } from "../../src/cli/ModuleAssemblyAssociation.js";
import { defaultAlwaysOnConfig } from "../../src/always-on/index.js";
import { defaultCronConfig } from "../../src/cron/index.js";
import { validateModuleAssembly } from "../../src/composition/moduleAssembly.js";

const config = "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n";

test("actual root retains construction managers and owner-defined complete selected membership", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "association-"));
  const pilotHome = join(root, "pilot-home");
  await mkdir(pilotHome);
  await writeFile(join(root, "pilotdeck.yaml"), config);
  await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
  const alwaysOn = defaultAlwaysOnConfig();
  alwaysOn.projects = { [root]: { enabled: true } };
  const cron = defaultCronConfig();
  cron.enabled = false;
  const automation = new ProjectAutomationBundle({ config: { alwaysOn, cron }, pilotHome });
  const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
    ...automation.getInitialGatewayOptions(), env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" } });
  try {
    const original = local.getRootModuleAssemblySnapshot();
    for (const id of ['gateway:client', 'gateway:entity-store', 'gateway:run-registry']) {
      assert.equal(original.bindings.filter(binding => binding.record.instanceId === id).length, 1);
    }
    for (const binding of original.bindings.filter(binding => !binding.record.instanceId.startsWith('gateway:'))) {
      assert.ok(original.ownership?.some(relation => relation.owner.instanceId === 'gateway:client' && relation.member === binding.record));
    }
    assert.equal(original.bindings.find(binding => binding.record.instanceId === "gateway:client")!.value, local.gateway);
    for (const binding of original.bindings) assert.ok(original.records.includes(binding.record));
    assert.equal(local.getRootModuleAssemblySnapshot(), original);
    automation.attach({ agentGateway: local.gateway, moduleAssembly: original, updateSubsystems: local.updateSubsystems });
    const selected = local.getModuleAssemblySnapshot();
    const again = local.getModuleAssemblySnapshot();
    for (const record of selected.records) assert.equal(again.records.find(next => next.instanceId === record.instanceId), record);
    for (const record of original.records) assert.ok(selected.records.includes(record));
    const generation = selected.bindings.find(binding => binding.value === automation)!;
    assert.equal(generation.record.moduleId, "ProjectAutomationBundle");
    for (const [moduleId, implementationId] of [["CronManager", "CronManager"], ["AlwaysOnManager", "AlwaysOnManager"], ["AlwaysOnControlPort", "AlwaysOnRuntime"]]) {
      const binding = selected.bindings.find(binding => binding.record.moduleId === moduleId)!;
      assert.ok(binding, moduleId);
      assert.equal(binding.value.constructor.name, implementationId);
      assert.equal(binding.record.implementationId, implementationId);
      assert.ok(binding.record.lifecycle.rollback);
    }
    const managers = selected.bindings.filter(binding => binding.value !== automation
      && ['CronManager', 'AlwaysOnManager'].includes(binding.record.moduleId));
    for (const manager of managers) assert.ok(generation.record.requires.some(edge => edge.providerId === manager.record.instanceId));
    for (const edge of generation.record.requires) assert.ok(selected.bindings.some(binding =>
      binding.record.instanceId === edge.providerId && managers.some(manager => manager.value === binding.value)));
    for (const binding of selected.bindings.filter(binding => !binding.record.owner.startsWith('borrowed;') && !original.records.includes(binding.record) && binding.value !== automation)) {
      assert.ok(selected.ownership?.some(relation => relation.owner === generation.record && relation.member === binding.record));
    }
    for (const moduleId of ["CronManagerGatewayBinding", "AlwaysOnManagerGatewayBinding", "AlwaysOnAgentGatewayBinding"]) {
      const record = selected.records.find(record => record.moduleId === moduleId);
      assert.ok(record, moduleId);
      assert.ok(record.requires.some(dependency => dependency.providerId === "gateway:client"));
    }
    for (const binding of selected.bindings) {
      assert.ok(!binding.record.owner.startsWith("borrowed;"), `Native selected ${binding.record.moduleId} has its original producer`);
    }
    const before = JSON.stringify(selected.records);
    assert.throws(() => validateModuleAssembly(selected.records.filter(record => record.instanceId !== "gateway:client")), /Unsatisfied module dependency/);
    assert.throws(() => validateModuleAssembly(selected.records.map(record => record.instanceId === "gateway:client"
      ? { ...record, provides: record.provides.filter(port => port.port !== "CronAgentGatewayPort") } : record)), /Unsatisfied module dependency/);
    assert.throws(() => validateModuleAssembly(selected.records.map(record => record.instanceId === generation.record.instanceId
      ? { ...record, requiredCapabilities: [{ providerId: "gateway:client", port: "CronAgentGatewayPort", capability: "unreported" }] } : record)), /Missing required or safety capability/);
    assert.throws(() => validateModuleAssembly(selected.records.map(record => record.instanceId === "gateway:entity-store"
      ? { ...record, requires: [{ providerId: generation.record.instanceId, port: "ProjectAutomationBundle", version: "1", methods: ["start"] }] } : record)), /Cyclic module dependency/);
    const binding = original.bindings[0]!;
    assert.throws(() => validateModuleAssemblyAssociation({ records: original.records,
      bindings: [binding, { value: {}, record: binding.record }] }), /Conflicting module implementation/);
    assert.throws(() => combineModuleAssemblyAssociations([original, { records: [{ ...binding.record }], bindings: [] }]), /Conflicting retained module record/);
    assert.equal(JSON.stringify(selected.records), before);
    const empty = new ProjectAutomationBundle({ config: {}, pilotHome });
    empty.attach({ agentGateway: local.gateway, moduleAssembly: original, updateSubsystems() {} });
    const first = empty.getModuleAssemblySnapshot().bindings.find(binding => binding.value === empty)!.record;
    await empty.start();
    await empty.stop();
    await empty.start();
    const second = empty.getModuleAssemblySnapshot().bindings.find(binding => binding.value === empty)!.record;
    assert.notEqual(first.instanceId, second.instanceId);
    await empty.stop();
  } finally {
    await automation.stop();
    await local.dispose();
  }
});

test("selected missing native manager metadata refuses activation through original startup rollback", async () => {
  let starts = 0, stops = 0;
  const cron = defaultCronConfig();
  const provider = { getTools: () => [], bindAgentGateway() {}, async start() { starts++; }, async stop() { stops++; } };
  const bundle = new ProjectAutomationBundle({ config: { cron }, pilotHome: process.env.PILOT_HOME!, createCronManager: () => provider as never });
  bundle.attach({ agentGateway: { async *submitTurn() {}, async abortTurn() {}, async closeSession() {} },
    moduleAssembly: { records: [], bindings: [] }, updateSubsystems() {} });
  await assert.rejects(bundle.start(), (error: unknown) => {
    assert.ok(error instanceof AggregateError);
    assert.match(String(error.cause), /original module assembly metadata/);
    assert.equal(error.errors[0], error.cause);
    return true;
  });
  assert.equal(starts, 0);
  assert.equal(stops, 1);
  await bundle.stop();
  assert.equal(stops, 1);
});
