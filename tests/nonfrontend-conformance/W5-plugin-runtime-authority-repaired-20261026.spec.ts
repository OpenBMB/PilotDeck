import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime, PluginRuntimeView } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'owner-port-'));
  const pilotHome = join(root, 'home'), managed = join(pilotHome, 'plugins'), target = join(managed, 'held');
  await mkdir(target, { recursive: true });
  const authority = new PluginContributionAuthority(join(root, 'authority.sqlite'));
  authority.claimDirectory(managed);
  const owner = {}, releaseOwner = authority.retainOwner(owner);
  // Fixture binds the actual original authority. W6 production adapter integration is separate.
  let originalRuntime: object | undefined;
  const contributionOwner = { assertAdmission(input: { runtime: object; projectRoot: string; pilotHome: string }) {
    originalRuntime ??= input.runtime;
    if (input.runtime !== originalRuntime || input.projectRoot !== root || input.pilotHome !== pilotHome) {
      throw Object.assign(new Error('Runtime is outside original owner binding'), { code: 'result_unknown' });
    }
    authority.assertOwnerCoverage([owner]); authority.assertDirectory(managed);
    const releaseProbe = authority.retainOwner({}); releaseProbe();
  } };
  return { root, pilotHome, target, managed, authority, owner, releaseOwner, contributionOwner,
    cleanup() { releaseOwner(); authority.releaseAfterDrain(); } };
}

test('W5 enrolled runtime retains host coverage and refuses refresh leases and views while original deletion fence exists', async () => {
  const f = await fixture();
  let disposed = 0;
  const plugin = { name: 'held', path: f.target, source: 'builtin' as const, manifest: { name: 'held' },
    routerContributions: [{ id: 'resource', createCustomRouter: () => ({ id: 'resource', async decide() { return { model: 'live' }; } }) }],
    dispose() { disposed++; } };
  const runtime = new PluginRuntime({ projectRoot: f.root, pilotHome: f.pilotHome, builtinPlugins: [plugin], contributionOwner: f.contributionOwner });
  try {
    await runtime.refresh();
    const unrelated = new PluginRuntime({ projectRoot: f.root, pilotHome: f.pilotHome, contributionOwner: f.contributionOwner });
    await assert.rejects(unrelated.refresh(), { code: 'result_unknown' });
    await unrelated.dispose();
    const view = runtime.createView();
    assert.deepEqual(await view.lookupRouter('resource')!.decide({} as never), { model: 'live' });
    f.authority.sealDeletion(f.target, 'original');
    await assert.rejects(runtime.refresh(), { code: 'result_unknown' });
    await assert.rejects(runtime.reloadOutputStyles(), { code: 'result_unknown' });
    assert.throws(() => runtime.acquireSessionContributions(), { code: 'result_unknown' });
    assert.throws(() => runtime.snapshotContributions(), { code: 'result_unknown' });
    assert.throws(() => runtime.snapshotSessionContributions(), { code: 'result_unknown' });
    assert.throws(() => runtime.snapshotCommandCatalog(), { code: 'result_unknown' });
    assert.throws(() => runtime.snapshot(), { code: 'result_unknown' });
    assert.throws(() => runtime.createView([plugin]), { code: 'result_unknown' });
    assert.throws(() => view.lookupRouter('resource'), { code: 'result_unknown' });
    await runtime.dispose(); assert.equal(disposed, 1);
    f.authority.finishDeletion(f.target, 'original');
  } finally { await runtime.dispose(); f.cleanup(); }
});

test('W5 independently enrolled runtime is visible as an extra authority owner until its confirmed disposal', async () => {
  const f = await fixture(), extra = {}, releaseExtra = f.authority.retainOwner(extra);
  const runtime = new PluginRuntime({ projectRoot: f.root, pilotHome: f.pilotHome,
    contributionOwner: { assertAdmission() { f.authority.assertOwnerCoverage([f.owner, extra]); } } });
  try {
    await runtime.refresh();
    assert.throws(() => f.authority.assertOwnerCoverage([f.owner]), { code: 'result_unknown' });
    await runtime.dispose(); releaseExtra();
    f.authority.assertOwnerCoverage([f.owner]);
  } finally { await runtime.dispose(); releaseExtra(); f.cleanup(); }
});

test('W5 held rebuild validation cannot publish after its original authority admission is fenced', async () => {
  const f = await fixture(), entered = gate(), release = gate();
  let disposals = 0, instance = 0;
  function create(): import('../../src/extension/plugins/protocol/plugin.js').PilotDeckLoadedPlugin {
    const id = ++instance;
    return { name: 'held', path: f.target, source: 'builtin', manifest: { name: 'held' }, dispose() { disposals++; },
      async rebuild() { return { plugin: create(), async validate() { entered.release(); await release.promise; return true; } }; },
      routerContributions: [{ id: 'resource', createCustomRouter: () => ({ id: 'resource', async decide() { return { model: String(id) }; } }) }] };
  }
  const runtime = new PluginRuntime({ projectRoot: f.root, pilotHome: f.pilotHome, builtinPlugins: [create()], contributionOwner: f.contributionOwner });
  await runtime.refresh();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: f.target });
  await owner.drain();
  const refusal = assert.rejects(owner.finish('cancelled'), { code: 'result_unknown' });
  await entered.promise;
  f.authority.sealDeletion(f.target, 'late'); release.release();
  try {
    await refusal; assert.deepEqual(runtime.snapshot(), []); assert.equal(disposals, 2);
    await runtime.dispose(); f.authority.finishDeletion(f.target, 'late');
  } finally { release.release(); await runtime.dispose(); f.cleanup(); }
});

test('W5 standalone data view remains usable but executable view requires an enrolled owner', async () => {
  const f = await fixture();
  try {
    await writeFile(join(f.target, 'plugin.json'), JSON.stringify({ name: 'pure' }));
    const parsed = await (await import('../../src/extension/plugins/loading/PluginLoader.js')).loadPluginFromPath(f.target, 'project');
    assert.equal(new PluginRuntimeView([parsed]).snapshot()[0], parsed);
    assert.throws(() => new PluginRuntimeView([{ ...parsed, dispose() {} }]), { code: 'result_unknown' });
  } finally { f.cleanup(); }
});

test('W5 enrolled runtime keeps failed reconstruction cleanup and refuses disposal without replay or reallocation', async () => {
  const f = await fixture();
  const refusal = new Error('original enrolled candidate cleanup refusal');
  let allocated = 0, cleanupAttempts = 0;
  function create(): import('../../src/extension/plugins/protocol/plugin.js').PilotDeckLoadedPlugin {
    const id = ++allocated;
    return { name: 'held', path: f.target, source: 'builtin', manifest: { name: 'held' },
      async rebuild() { return { plugin: create(), validate: () => false }; },
      dispose() { if (id > 1) { cleanupAttempts++; throw refusal; } } };
  }
  const runtime = new PluginRuntime({ projectRoot: f.root, pilotHome: f.pilotHome, builtinPlugins: [create()], contributionOwner: f.contributionOwner });
  await runtime.refresh();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: f.target });
  await owner.drain();
  try {
    await assert.rejects(owner.finish('cancelled'), error => error instanceof AggregateError && error.errors.includes(refusal));
    await assert.rejects(owner.finish('cancelled'), error => error === refusal);
    await assert.rejects(runtime.dispose(), error => error === refusal);
    assert.equal(runtime.lifecycleState, 'draining');
    assert.equal(allocated, 2); assert.equal(cleanupAttempts, 1);
    assert.throws(() => f.authority.releaseAfterDrain(), { code: 'result_unknown' });
    assert.equal(runtime.createView().lookupRouter('resource'), undefined);
  } finally { f.cleanup(); }
});
