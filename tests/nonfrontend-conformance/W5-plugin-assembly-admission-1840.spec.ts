import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';

test('W5 1840 plugin assembly duplicate identity refuses before generation publication or original retirement', async () => {
  const sink = new RuntimeEntityStore(), scope = { projectId: '/original-project', sessionId: 'original-session' };
  const observation = new RuntimeObservation(scope, sink);
  const registry = new PluginRegistry(observation); let disposals = 0;
  const plugin = (version: string): PilotDeckLoadedPlugin => ({ name: 'original', path: '/original-project/plugin', source: 'builtin',
    manifest: { name: 'original', version }, async dispose() { disposals++; } });
  const original = plugin('1'), replacement = plugin('2');
  registry.replaceAll([original]); const lease = registry.acquire();
  const records = sink.query(scope).records;
  try {
    for (const values of [[replacement, replacement], [replacement, plugin('3')]]) {
      assert.throws(() => registry.replaceAll(values), /Duplicate module instance: original@builtin/);
      assert.equal(registry.currentGeneration, 1); assert.equal(registry.state, 'active');
      assert.deepEqual(registry.list(), [original]); assert.equal(lease.plugins[0], original);
      assert.deepEqual(sink.query(scope).records, records); assert.equal(disposals, 0);
    }
    const later = registry.replaceAll([replacement]);
    assert.equal(later.generation, 2); assert.equal(later.retiringLeaseCount, 1);
    const retiring = later.disposeRemoved(); let drained = false; void retiring.then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false); assert.equal(disposals, 0);
    await lease.release(); await retiring; assert.equal(disposals, 1);
    await registry.dispose(); assert.equal(disposals, 2);
  } finally { await lease.release(); await registry.dispose(); }
});

test('W5 1840 plugin package version is metadata while exact source identity and registry generation remain separate', async () => {
  const registry = new PluginRegistry();
  const builtin: PilotDeckLoadedPlugin = { name: 'same-name', path: '/private/builtin', source: 'builtin',
    manifest: { name: 'same-name', version: '999-future-package' } };
  const project: PilotDeckLoadedPlugin = { name: 'same-name', path: '/private/project', source: 'project',
    manifest: { name: 'same-name', version: '0-local-package' } };
  try {
    const result = registry.replaceAll([builtin, project]); assert.equal(result.generation, 1);
    assert.deepEqual(registry.list(), [builtin, project]);
    const lease = registry.acquire(); assert.equal(lease.generation, 1);
    assert.equal(lease.plugins[0]?.manifest.version, '999-future-package');
    assert.equal(lease.plugins[1]?.manifest.version, '0-local-package');
    await lease.release(); assert.equal(registry.currentGeneration, 1);
  } finally { await registry.dispose(); }
});
