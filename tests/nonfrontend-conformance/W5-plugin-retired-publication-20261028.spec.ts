import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

for (const outcome of ['success', 'Error', 'false'] as const) {
  test(`W5 plugin retired instance cannot reenter publication while original disposer awaits ${outcome}`, async () => {
    const registry = new PluginRegistry();
    const entered = gate();
    const held = gate();
    const refusal = outcome === 'Error' ? new Error('original retirement refusal') : false;
    let calls = 0;
    const old: PilotDeckLoadedPlugin = {
      name: 'replaced', path: '/w5/replaced', source: 'builtin', manifest: { name: 'replaced' },
      async dispose() {
        calls++;
        entered.release();
        await held.promise;
        if (outcome !== 'success') throw refusal;
      },
    };
    const fresh: PilotDeckLoadedPlugin = { ...old, dispose: undefined };
    registry.replaceAll([old]);
    const replacement = registry.replaceAll([fresh]);
    const retirement = replacement.disposeRemoved().then(() => undefined, error => error);
    await entered.promise;
    try {
      assert.throws(() => registry.replaceAll([old]), /retired plugin instance/);
      assert.equal(registry.currentGeneration, replacement.generation);
      assert.deepEqual(registry.list(), [fresh]);
      const lease = registry.acquire();
      assert.equal(lease.plugins[0], fresh);
      await lease.release();
      assert.equal(calls, 1);
      assert.equal(registry.isDisposed(old), false);
    } finally {
      // Keep the failing predecessor schedule from leaving an old object active.
      registry.replaceAll([]);
      held.release();
      await retirement;
      await registry.dispose().catch(() => undefined);
    }
    assert.equal(await retirement, outcome === 'success' ? undefined : refusal);
    assert.equal(calls, 1);
    assert.equal(registry.isDisposed(old), outcome === 'success');
    assert.equal(registry.state, outcome === 'success' ? 'disposed' : 'draining');
  });
}
