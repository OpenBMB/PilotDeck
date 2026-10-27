import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const loaded = (path: string, dispose: () => Promise<void>, source: PilotDeckLoadedPlugin['source'] = 'builtin'): PilotDeckLoadedPlugin => ({
  name: 'held', path, source, manifest: { name: 'held', version: '1' }, dispose,
});

test('W4 repaired exact owner fence withdraws synchronously and orders original disposal', async () => {
  for (const source of ['builtin', 'global', 'project'] as const) {
    const registry = new PluginRegistry();
    let disposals = 0;
    let complete!: () => void;
    const disposing = new Promise<void>(resolve => { complete = resolve; });
    const original = loaded('/w4/held', async () => { disposals++; await disposing; }, source);
    registry.replaceAll([original]);
    const lease = registry.acquire();
    try {
      assert.equal((await registry.beginDeletion({ name: 'other', path: original.path })).status, 'refused');
      assert.equal((await registry.beginDeletion({ name: original.name, path: '/w4/other' })).status, 'refused');
      const draining = registry.beginDeletion({ name: original.name, path: original.path });
      assert.deepEqual(registry.acquire().plugins, [], 'withdrawal occurs before the first await');
      const replacement = registry.replaceAll([loaded(original.path, async () => undefined, source)]);
      assert.deepEqual(replacement.next, [], 'concurrent refresh cannot publish the fenced target');
      assert.equal((await registry.beginDeletion({ name: original.name, path: original.path })).status, 'result_unknown');
      assert.equal(disposals, 0);
      const releasing = lease.release();
      await tick();
      assert.equal(disposals, 1);
      complete();
      await releasing;
      const result = await draining;
      assert.equal(result.status, 'authorized');
      if (result.status === 'authorized') await result.authorization.finish('deleted');
      assert.equal(disposals, 1, 'repeated release does not replay disposal');
    } finally {
      complete();
      await lease.release();
      await registry.dispose();
    }
  }
});

test('W4 repaired owner waits matching retired generation leases and disposers', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w4-delete-retired-'));
  const counts = { old: 0, current: 0 };
  const builtins = [loaded(join(root, 'held'), async () => { counts.old++; })];
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'), builtinPlugins: builtins });
  await runtime.refresh();
  const old = runtime.acquireSessionContributions();
  builtins[0] = loaded(join(root, 'held'), async () => { counts.current++; });
  await runtime.refresh();
  const current = runtime.acquireCommandCatalog();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: join(root, 'held') });
  let authorized = false;
  const draining = owner.drain().then(() => { authorized = true; });
  try {
    await current.release();
    await tick();
    assert.deepEqual({ authorized, ...counts }, { authorized: false, old: 0, current: 1 });
  } finally {
    await Promise.allSettled([old.release(), current.release()]);
    await draining;
    await runtime.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test('W4 repaired failed retired disposer keeps deletion result_unknown without replay', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w4-delete-retired-failure-'));
  let failedDisposals = 0;
  const builtins = [loaded(join(root, 'held'), async () => { failedDisposals++; throw new Error('old disposer failed'); })];
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'), builtinPlugins: builtins });
  await runtime.refresh();
  const old = runtime.acquireSessionContributions();
  builtins[0] = loaded(join(root, 'held'), async () => undefined);
  await runtime.refresh();
  await assert.rejects(old.release(), /old disposer failed/);
  try {
    const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: join(root, 'held') });
    await assert.rejects(owner.drain(), { code: 'result_unknown' });
    await assert.rejects(owner.finish('deleted'), { code: 'result_unknown' });
  } finally {
    await runtime.dispose().catch(() => undefined);
    assert.equal(failedDisposals, 1);
    await rm(root, { recursive: true, force: true });
  }
});

test('W4 repaired cancelled owner reconstructs fresh usable builtin contributions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w4-delete-cancelled-'));
  let disposals = 0;
  const original = loaded(join(root, 'held'), async () => { disposals++; });
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'), builtinPlugins: [original] });
  try {
    await runtime.refresh();
    const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: original.path });
    await owner.drain();
    await owner.finish('cancelled');
    const atFinish = runtime.snapshot();
    await runtime.refresh();
    const afterRefresh = runtime.snapshot();
    assert.deepEqual({ restoredAtFinish: atFinish.length === 1, reusedDisposed: afterRefresh.includes(original), disposals },
      { restoredAtFinish: true, reusedDisposed: false, disposals: 1 });
  } finally {
    await runtime.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test('W4 repaired deletion closes output-style lookup synchronously with registry admission', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w4-delete-style-'));
  const original = loaded(join(root, 'held'), async () => undefined);
  original.outputStyles = [{ name: 'held:style', path: join(root, 'held/style.md'), content: 'held style', frontmatter: {}, isSkill: false }];
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'), builtinPlugins: [original] });
  await runtime.refresh();
  assert.ok(runtime.getOutputStyle('held:style'));
  const lease = runtime.acquireContributionSnapshot();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: original.path });
  const draining = owner.drain();
  try {
    assert.equal(runtime.snapshot().length, 0);
    assert.equal(runtime.getOutputStyle('held:style'), undefined);
    assert.equal(runtime.createView([original]).getOutputStyle('held:style'), undefined);
  } finally {
    await lease.release();
    await draining;
    await runtime.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test('W4 repaired failed current disposer retains its fence without replay', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w4-delete-failure-'));
  let disposals = 0;
  const original = loaded(join(root, 'held'), async () => { disposals++; throw new Error('current disposer failed'); });
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: root, builtinPlugins: [original] });
  try {
    await runtime.refresh();
    const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: original.path });
    await assert.rejects(owner.drain(), { code: 'result_unknown' });
    await assert.rejects(owner.drain(), { code: 'result_unknown' });
    await assert.rejects(owner.finish('cancelled'), { code: 'result_unknown' });
    await runtime.refresh();
    assert.deepEqual(runtime.snapshot(), []);
  } finally {
    await runtime.dispose().catch(() => undefined);
    assert.equal(disposals, 1);
    await rm(root, { recursive: true, force: true });
  }
});

test('W5 original owner fence drains session/catalog leases before disposer', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plugin-delete-owner-'));
  const pluginPath = join(root, 'held');
  let releaseDisposer!: () => void;
  const disposer = new Promise<void>(resolve => { releaseDisposer = resolve; });
  let disposals = 0;
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'),
    builtinPlugins: [{ name: 'held', path: pluginPath, source: 'builtin', manifest: { name: 'held', version: '1' },
      outputStyles: [{ name: 'held-style', path: join(pluginPath, 'style.md'), content: 'style', frontmatter: {}, isSkill: false }],
      async dispose() { disposals++; await disposer; } }] });
  const session = await (async () => { await runtime.refresh(); return runtime.acquireSessionContributions(); })();
  const catalog = runtime.acquireCommandCatalog();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath });
  try {
    assert.equal(runtime.getOutputStyle('held-style')?.content, 'style');
    const draining = owner.drain();
    await tick();
    assert.equal(runtime.snapshot().some(item => item.path === pluginPath), false);
    assert.equal(runtime.getOutputStyle('held-style'), undefined);
    const refreshed = await runtime.refresh();
    assert.equal(refreshed.some(item => item.path === pluginPath), false);
    assert.equal(disposals, 0);
    releaseDisposer();
    await tick();
    assert.equal(disposals, 0);
    await Promise.all([session.release(), catalog.release()]);
    await draining;
    assert.equal(disposals, 1);
    await owner.finish('deleted');
  } finally {
    releaseDisposer();
    await Promise.allSettled([session.release(), catalog.release()]);
    await runtime.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});

test('W5 original owner failure keeps an unknown fence across refresh', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plugin-delete-unknown-'));
  const pluginPath = join(root, 'held');
  const failure = new Error('dispose failed');
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'),
    builtinPlugins: [{ name: 'held', path: pluginPath, source: 'builtin', manifest: { name: 'held', version: '1' },
      async dispose() { throw failure; } }] });
  try {
    await runtime.refresh();
    const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath });
    await assert.rejects(owner.drain(), error => error instanceof Error && (error as { code?: string }).code === 'result_unknown');
    await runtime.refresh();
    assert.equal(runtime.snapshot().some(item => item.path === pluginPath), false);
    await assert.rejects(owner.drain(), { code: 'result_unknown' });
    await assert.rejects(owner.finish('deleted'), { code: 'result_unknown' });
  } finally {
    await runtime.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});
