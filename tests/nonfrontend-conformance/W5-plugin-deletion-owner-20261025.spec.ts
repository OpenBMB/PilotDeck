import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

function plugin(path: string, dispose: () => Promise<void>): PilotDeckLoadedPlugin {
  return {
    name: 'held', path, source: 'builtin', manifest: { name: 'held', version: '1' },
    outputStyles: [{ name: 'held-style', path: join(path, 'style.md'), content: 'style', frontmatter: {}, isSkill: false }],
    dispose,
  };
}

test('W5 PluginRuntime deletion owner fences exact contributions through refresh and lease drain', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plugin-delete-owner-'));
  const pluginPath = join(root, 'held');
  let releaseDisposer!: () => void;
  const disposer = new Promise<void>(resolve => { releaseDisposer = resolve; });
  let disposals = 0;
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'),
    builtinPlugins: [plugin(pluginPath, async () => { disposals++; await disposer; })] });
  const session = await (async () => { await runtime.refresh(); return runtime.acquireSessionContributions(); })();
  const catalog = runtime.acquireCommandCatalog();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath });
  try {
    assert.equal(runtime.getOutputStyle('held-style')?.content, 'style');
    const draining = owner.drain();
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(runtime.snapshot().some(item => item.path === pluginPath), false);
    assert.equal(runtime.getOutputStyle('held-style'), undefined);
    const refreshed = await runtime.refresh();
    assert.equal(refreshed.some(item => item.path === pluginPath), false);
    assert.equal(disposals, 0, 'the owner waits for both old contribution leases');
    releaseDisposer();
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(disposals, 0, 'the disposer also waits for the old session/catalog leases');
    await Promise.all([session.release(), catalog.release()]);
    await draining;
    assert.equal(disposals, 1);
    await owner.finish('deleted');
  } finally {
    await Promise.allSettled([session.release(), catalog.release()]);
    await runtime.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});

test('W5 PluginRuntime deletion owner keeps an unknown fence after disposer failure', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plugin-delete-unknown-'));
  const pluginPath = join(root, 'held');
  const failure = new Error('dispose failed');
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'),
    builtinPlugins: [plugin(pluginPath, async () => { throw failure; })] });
  try {
    await runtime.refresh();
    const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath });
    await assert.rejects(owner.drain(), error => error instanceof Error && error.cause === undefined && (error as { code?: string }).code === 'result_unknown');
    await runtime.refresh();
    assert.equal(runtime.snapshot().some(item => item.path === pluginPath), false);
    await assert.rejects(owner.drain(), { code: 'result_unknown' });
    await assert.rejects(owner.finish('deleted'), { code: 'result_unknown' });
  } finally {
    await runtime.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});

test('W5 cancelled deletion requires successful rebuild validation before reopening admission', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plugin-delete-cancel-'));
  const pluginPath = join(root, 'held');
  const builtinPlugins = [plugin(pluginPath, async () => {})];
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'),
    builtinPlugins });
  try {
    await runtime.refresh();
    const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath });
    await owner.drain();
    await owner.finish('cancelled');
    const restored = runtime.snapshot();
    assert.equal(restored.length, 1, 'cancellation publishes a reconstructed contribution before returning');
    assert.notEqual(restored[0], builtinPlugins[0], 'cancellation never reopens the disposed object identity');
    const refreshed = await runtime.refresh();
    assert.equal(refreshed.some(item => item === builtinPlugins[0]), false, 'a later refresh never re-admits the disposed object identity');
  } finally {
    await runtime.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});
