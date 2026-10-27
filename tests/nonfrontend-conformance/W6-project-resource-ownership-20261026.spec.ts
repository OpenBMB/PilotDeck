import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { validateModuleAssemblyAssociation } from "../../src/cli/ModuleAssemblyAssociation.js";
import { LspService } from "../../src/lsp/index.js";
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from "undici";

const originalDispatcher = getGlobalDispatcher();
const refusingDispatcher = new MockAgent();
refusingDispatcher.disableNetConnect();
setGlobalDispatcher(refusingDispatcher);
test.after(async () => { setGlobalDispatcher(originalDispatcher); await refusingDispatcher.close(); });

const names = ["model", "modelProviders", "tokenAccounting", "router", "routerSessionCustomRouters", "pluginRuntime",
  "tools", "mcpProvider", "executionWorld", "instructionStorage", "toolResultSpill", "lsp"] as const;
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
async function fixture(suffix: string) {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, suffix));
  await writeFile(join(root, "pilotdeck.yaml"), JSON.stringify({ schemaVersion: 1, agent: { model: "fixture/none" },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { none: {} } } } } }));
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" } });
  await local.ready;
  return { root, local };
}

test("actual project objects retain unique original ownership, mixed-edge validation and held retirement", async () => {
  const { root, local } = await fixture("project-held-");
  const entered = deferred(), release = deferred();
  let disposals = 0;
  try {
    const first = local.registry.resolve(root), initial = local.getModuleAssemblySnapshot();
    const initialBytes = JSON.stringify(initial.records);
    const bundle = initial.bindings.find(binding => binding.value === first.resourcesBundle)!.record;
    const facade = initial.bindings.find(binding => binding.value === local.gateway)!.record;
    for (const name of names) {
      const bindings = initial.bindings.filter(binding => binding.value === first[name]);
      assert.equal(bindings.length, 1, name);
      const relations = initial.ownership!.filter(relation => relation.member === bindings[0]!.record);
      assert.equal(relations.length, 1, name);
      assert.equal(relations[0]!.owner, bundle);
      assert.equal(initial.records.find(record => record.instanceId === bindings[0]!.record.instanceId), bindings[0]!.record);
    }
    const model = initial.bindings.find(binding => binding.value === first.model)!.record;
    const world = initial.bindings.find(binding => binding.value === first.executionWorld)!.record;
    const toolsOwner = initial.bindings.find(binding => binding.value === first.tools)!.record;
    for (const tool of first.tools.listAll()) {
      const selected = initial.bindings.filter(binding => binding.value === tool);
      assert.equal(selected.length, 1, tool.name);
      assert.equal(initial.ownership!.find(relation => relation.member === selected[0]!.record)!.owner, toolsOwner);
    }
    for (const name of ["fs", "subprocess", "shell", "detachedShell", "attachmentDelivery", "planStorage",
      "executionWorkspace", "codeRuntime", "executionTransport", "backgroundTasks", "executeCodeSandbox", "network"] as const) {
      const value = first.executionWorld[name];
      if (!value) continue;
      const selected = initial.bindings.filter(binding => binding.value === value);
      assert.equal(selected.length, 1, name);
      assert.equal(initial.ownership!.find(relation => relation.member === selected[0]!.record)!.owner, world, name);
    }
    assert.throws(() => validateModuleAssemblyAssociation({ ...initial, ownership: [...initial.ownership!, { owner: facade, member: model }] }), /conflicting selected owners/);
    assert.throws(() => validateModuleAssemblyAssociation({ ...initial, ownership: [...initial.ownership!, { owner: model, member: facade }] }), /Cyclic module ownership/);
    assert.throws(() => validateModuleAssemblyAssociation({ ...initial, bindings: [...initial.bindings, { record: model, value: {} }] }), /Conflicting module implementation/);
    assert.throws(() => validateModuleAssemblyAssociation({ ...initial, records: initial.records.filter(record => record !== bundle) }), /exact selected producer records/);
    first.lsp.registerProvider({ id: "held", extensionToLanguage: { ".hold": "held" },
      async query() { throw new Error("No business query"); },
      async dispose() { disposals++; entered.resolve(); await release.promise; } });
    local.registry.invalidate(root);
    await entered.promise;
    assert.equal(first.runtimeState, "retired");
    const disposal = first.disposePromise!;
    const held = local.getModuleAssemblySnapshot();
    assert.ok(held.bindings.some(binding => binding.value === first.lsp));
    assert.equal(held.records.find(record => record.instanceId === bundle.instanceId), bundle);
    assert.ok(held.ownership!.includes(initial.ownership!.find(relation => relation.member === bundle)!));
    const second = local.registry.resolve(root);
    assert.notEqual(second.resourcesBundle, first.resourcesBundle);
    const replaced = local.getModuleAssemblySnapshot();
    assert.ok(replaced.bindings.some(binding => binding.value === first.lsp));
    assert.ok(replaced.bindings.some(binding => binding.value === second.lsp));
    assert.equal(JSON.stringify(initial.records), initialBytes);
    release.resolve();
    await disposal;
    assert.equal(first.runtimeState, "disposed");
    const retired = local.getModuleAssemblySnapshot();
    assert.ok(!retired.bindings.some(binding => binding.value === first.lsp || binding.value === first.resourcesBundle));
    assert.ok(retired.bindings.some(binding => binding.value === second.lsp));
    assert.ok(initial.bindings.some(binding => binding.value === first.lsp));
    await first.resourcesBundle.dispose();
    assert.equal(disposals, 1);
    await local.dispose();
    assert.ok(!local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === second.lsp));
    assert.throws(() => local.registry.resolve(root), /disposed/);
    await writeFile(join(root, "observations.json"), JSON.stringify({ initial: initial.records, ownership: initial.ownership,
      held: held.records, replaced: replaced.records, retired: retired.records, originalDisposals: disposals,
      nativeLspProvider: true, originalPromiseRetained: first.disposePromise === disposal, networkRequests: 0 }, null, 2));
  } finally { release.resolve(); await local.dispose(); }
});

test("original failed project cleanup retains objects, owner and cached rejection without replay", async () => {
  const { root, local } = await fixture("project-failed-");
  const failure = new Error("original native LSP cleanup failure");
  let disposals = 0;
  const runtime = local.registry.resolve(root), before = local.getModuleAssemblySnapshot();
  runtime.lsp.registerProvider({ id: "failed", extensionToLanguage: { ".fail": "failed" },
    async query() { throw new Error("No business query"); }, async dispose() { disposals++; throw failure; } });
  local.registry.invalidate(root);
  await assert.rejects(runtime.disposePromise!, error => error === failure);
  const rejected = runtime.disposePromise!;
  assert.equal(runtime.runtimeState, "retired");
  const after = local.getModuleAssemblySnapshot();
  for (const binding of before.bindings.filter(binding => names.some(name => runtime[name] === binding.value))) {
    assert.ok(after.bindings.some(item => item.value === binding.value && item.record === binding.record));
  }
  await assert.rejects(runtime.resourcesBundle.dispose(), error => error === failure);
  assert.equal(runtime.disposePromise, rejected);
  await assert.rejects(async () => { await local.dispose(); });
  await assert.rejects(async () => { await local.dispose(); });
  assert.equal(disposals, 1);
  assert.ok(local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === runtime.resourcesBundle));
  await writeFile(join(root, "observations.json"), JSON.stringify({ records: after.records, ownership: after.ownership,
    originalErrorRetained: true, originalDisposals: disposals, failedOwnerRetained: true, networkRequests: 0 }, null, 2));
});

test("failed project staging retains partial original objects until original rollback confirms", async () => {
  const { root, local } = await fixture("project-partial-");
  await local.dispose();
  const other = join(root, "other"); await mkdir(other);
  const entered = deferred(), release = deferred();
  let disposals = 0;
  const candidate = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" }, lspServiceFactory: input => {
      const service = new LspService();
      if (input.projectRoot === other) {
        service.registerProvider({ id: "rollback", extensionToLanguage: { ".rollback": "held" },
          async query() { throw new Error("No business query"); }, async dispose() { disposals++; entered.resolve(); await release.promise; } });
        Object.defineProperty(service, "query", { value: undefined });
      }
      return service;
    } });
  try {
    await candidate.ready;
    const before = candidate.getModuleAssemblySnapshot();
    assert.throws(() => candidate.registry.resolve(other), /requires method query/);
    await entered.promise;
    const partial = candidate.getModuleAssemblySnapshot();
    const additions = partial.bindings.filter(binding => !before.records.includes(binding.record));
    assert.ok(additions.some(binding => binding.record.moduleId === "ProjectRuntimeResourcesBundle"));
    assert.ok(additions.some(binding => binding.record.moduleId === "project.modelProviders"));
    assert.throws(() => candidate.registry.resolve(other), /rollback has not completed/);
    release.resolve();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    const after = candidate.getModuleAssemblySnapshot();
    assert.ok(additions.every(binding => !after.records.includes(binding.record)));
    assert.ok(additions.every(binding => partial.records.includes(binding.record)));
    assert.equal(disposals, 1);
  } finally { release.resolve(); await candidate.dispose(); }
});
