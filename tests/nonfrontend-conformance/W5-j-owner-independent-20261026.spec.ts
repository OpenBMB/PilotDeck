import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from 'undici';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { validateModuleAssemblyAssociation } from '../../src/cli/ModuleAssemblyAssociation.js';
import { LspService } from '../../src/lsp/index.js';

const oldDispatcher = getGlobalDispatcher(), refusing = new MockAgent(); refusing.disableNetConnect(); setGlobalDispatcher(refusing);
test.after(async () => { setGlobalDispatcher(oldDispatcher); await refusing.close(); });
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));
const contains = (reason: unknown, target: unknown): boolean => reason === target || reason instanceof AggregateError && reason.errors.some(error => contains(error, target)) || reason instanceof Error && reason.cause !== undefined && contains(reason.cause, target);
async function config(root: string) {
  await writeFile(join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1, agent: { model: 'fixture/none' },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { none: {} } } } } }));
}
async function fixture(name: string) {
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, name)); await config(root);
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' } }); await local.ready; return { root, local };
}

test('W5 J actual project/world/tool memberships retain original bundle records and reject a true mixed cycle', async () => {
  const { root, local } = await fixture('j-graph-');
  try {
    const runtime = local.registry.resolve(root), original = runtime.resourcesBundle.getModuleAssemblySnapshot();
    const graph = local.getModuleAssemblySnapshot(), again = local.getModuleAssemblySnapshot();
    const facade = graph.bindings.find(binding => binding.value === local.gateway)!.record;
    const bundle = original.bindings.find(binding => binding.value === runtime.resourcesBundle)!.record;
    const world = original.bindings.find(binding => binding.value === runtime.executionWorld)!.record;
    const toolRegistry = original.bindings.find(binding => binding.value === runtime.tools)!.record;
    const sandbox = original.bindings.find(binding => binding.value === runtime.executionWorld.executeCodeSandbox)!.record;
    const reached = new Set<object>();
    const visit = (record: typeof facade) => {
      if (reached.has(record)) return; reached.add(record);
      for (const edge of record.requires) { const provider = graph.records.find(item => item.instanceId === edge.providerId); assert.ok(provider); visit(provider); }
      for (const edge of graph.ownership ?? []) if (edge.owner === record) visit(edge.member);
    }; visit(facade);
    const rows: object[] = [];
    const check = (name: string, value: object, owner: typeof facade) => {
      const bindings = graph.bindings.filter(binding => binding.value === value); assert.equal(bindings.length, 1, name);
      const binding = bindings[0]!;
      assert.ok(original.bindings.some(item => item.value === value && item.record === binding.record), name);
      assert.ok(again.bindings.some(item => item.value === value && item.record === binding.record));
      assert.equal(graph.records.find(item => item.instanceId === binding.record.instanceId), binding.record);
      const owners = graph.ownership!.filter(edge => edge.member === binding.record); assert.equal(owners.length, 1, name); assert.equal(owners[0]!.owner, owner, name);
      assert.ok(again.ownership!.includes(owners[0]!)); assert.ok(reached.has(binding.record), name);
      rows.push({ name, record: binding.record.instanceId, owner: owner.instanceId });
    };
    const names = ['model', 'modelProviders', 'tokenAccounting', 'router', 'routerSessionCustomRouters', 'pluginRuntime',
      'tools', 'mcpProvider', 'executionWorld', 'instructionStorage', 'toolResultSpill', 'lsp'] as const;
    for (const name of names) check(`project.${name}`, runtime[name], bundle);
    for (const name of ['fs', 'subprocess', 'shell', 'detachedShell', 'attachmentDelivery', 'planStorage', 'executionWorkspace',
      'codeRuntime', 'executionTransport', 'executeCodeSandbox', 'backgroundTasks'] as const) check(`world.${name}`, runtime.executionWorld[name], world);
    check('world.executeCodeSandbox.port', runtime.executionWorld.executeCodeSandbox.port, sandbox);
    for (const definition of runtime.tools.listAll()) check(`tools.${definition.name}`, definition, toolRegistry);
    const router = graph.bindings.find(binding => binding.value === runtime.router)!.record;
    const providers = graph.bindings.find(binding => binding.value === runtime.modelProviders)!.record;
    assert.ok(router.requires.some(edge => edge.providerId === providers.instanceId));
    // Remove the router's old owner so this negative fails on the combined-edge cycle, not conflicting owners.
    const ownership = [...graph.ownership!.filter(edge => edge.member !== router), { owner: providers, member: router }];
    assert.throws(() => validateModuleAssemblyAssociation({ ...graph, ownership }), /Cyclic module ownership/);
    assert.throws(() => validateModuleAssemblyAssociation({ ...graph, ownership: [...graph.ownership!, { owner: facade, member: router }] }), /conflicting selected owners/);
    assert.throws(() => validateModuleAssemblyAssociation({ ...graph, records: graph.records.filter(record => record !== bundle) }), /exact selected producer records/);
    assert.throws(() => validateModuleAssemblyAssociation({ ...graph, bindings: [...graph.bindings, { value: {}, record: router }] }), /Conflicting module implementation/);
    await writeFile(join(root, 'observations.json'), JSON.stringify({ rows, mixedCycle: { requires: [router.instanceId, providers.instanceId], ownership: [providers.instanceId, router.instanceId], rejected: true },
      originalBundleRecordIdentity: true, stableRelationIdentity: true, negativeControls: 4, originalCleanupUnchanged: true }, null, 2));
  } finally { await local.dispose(); }
});

for (const mode of ['held-success', 'failed'] as const) test(`W5 J actual SDK plugin ${mode} retains original membership until selected hook settles`, async () => {
  const { root, local } = await fixture(`j-sdk-${mode}-`), sdk = join(root, 'sdk'); await mkdir(sdk);
  await writeFile(join(sdk, 'plugin.json'), JSON.stringify({ name: 'w5-j-native-sdk', version: '1' }));
  const entered = deferred(), release = deferred(), failure = new Error('original selected SDK cleanup failure');
  let calls = 0, settled = false;
  try {
    await local.registry.setSdkSessionConfig('sdk', { plugins: [{ type: 'local', path: sdk }] }, root);
    const before = local.getModuleAssemblySnapshot();
    const binding = before.bindings.find(item => item.record.moduleId === 'sdk.plugin')!; assert.ok(binding);
    const plugin = binding.value as { dispose?: () => Promise<void> };
    // The disk loader has no disposer. Install a test-owned selected hook on the actual retained object; original registry drain invokes it.
    plugin.dispose = async () => { calls++; entered.resolve(); await release.promise; if (mode === 'failed') throw failure; };
    const owner = before.ownership!.find(edge => edge.member === binding.record)!;
    const dispose = Promise.resolve(local.dispose()); void dispose.then(() => { settled = true; }, () => { settled = true; });
    await entered.promise; await tick(); assert.equal(settled, false);
    const during = local.getModuleAssemblySnapshot();
    assert.ok(during.bindings.some(item => item.value === plugin && item.record === binding.record));
    assert.equal(during.ownership!.filter(edge => edge.member === binding.record).length, 1);
    assert.equal(during.ownership!.find(edge => edge.member === binding.record)!.owner, owner.owner);
    release.resolve();
    if (mode === 'failed') {
      await assert.rejects(dispose, reason => contains(reason, failure));
      await assert.rejects(async () => { await local.dispose(); }, reason => contains(reason, failure));
      assert.ok(local.getModuleAssemblySnapshot().bindings.some(item => item.value === plugin && item.record === binding.record));
    } else { await dispose; assert.ok(!local.getModuleAssemblySnapshot().bindings.some(item => item.value === plugin)); }
    assert.equal(calls, 1); assert.ok(before.bindings.some(item => item.value === plugin && item.record === binding.record));
    await writeFile(join(root, 'observations.json'), JSON.stringify({ mode, calls, heldSettlement: false, originalObjectAndRecordRetained: true,
      uniqueOriginalOwner: true, removedOnlyOnSuccess: mode === 'held-success', originalFailureRetained: mode === 'failed',
      hook: 'Test-owned hook on actual disk-loader plugin, exercised through unchanged original registry drain; not native plugin effect acceptance' }, null, 2));
  } finally { release.resolve(); await Promise.resolve(local.dispose()).catch(() => undefined); }
});

test('W5 J failed partial rollback retains exact partial objects records and original failure without new acquisition', async () => {
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'j-partial-failure-')); await config(root);
  const other = join(root, 'other'); await mkdir(other);
  const entered = deferred(), release = deferred(), failure = new Error('original partial native LSP disposal failure');
  let calls = 0, acquisitions = 0;
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' }, lspServiceFactory: input => {
      const service = new LspService();
      if (input.projectRoot === other) {
        acquisitions++; service.registerProvider({ id: 'failed-rollback', extensionToLanguage: { '.rollback': 'test' },
          async query() { assert.fail('No query authorized'); }, async dispose() { calls++; entered.resolve(); await release.promise; throw failure; } });
        Object.defineProperty(service, 'query', { value: undefined });
      } return service;
    } });
  try {
    await local.ready; const initial = local.getModuleAssemblySnapshot();
    assert.throws(() => local.registry.resolve(other), /requires method query/); await entered.promise;
    const partial = local.getModuleAssemblySnapshot(), added = partial.bindings.filter(item => !initial.records.includes(item.record));
    assert.ok(added.some(item => item.record.moduleId === 'ProjectRuntimeResourcesBundle'));
    assert.ok(added.some(item => item.record.moduleId === 'project.modelProviders'));
    assert.throws(() => local.registry.resolve(other), /rollback has not completed/); assert.equal(acquisitions, 1);
    release.resolve(); await tick(); await tick();
    await assert.rejects(async () => { await local.dispose(); }, reason => contains(reason, failure));
    await assert.rejects(async () => { await local.dispose(); }, reason => contains(reason, failure));
    const after = local.getModuleAssemblySnapshot();
    for (const item of added) assert.ok(after.bindings.some(binding => binding.value === item.value && binding.record === item.record));
    assert.equal(calls, 1); assert.equal(acquisitions, 1);
    await writeFile(join(root, 'observations.json'), JSON.stringify({ addedRecords: added.map(item => item.record),
      originalPartialIdentityRetained: true, originalFailureRetained: true, calls, acquisitions, unsafeReuseRefused: true }, null, 2));
  } finally { release.resolve(); await Promise.resolve(local.dispose()).catch(() => undefined); }
});
