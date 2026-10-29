import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

function plugin(path: string, dispose?: () => Promise<void>): PilotDeckLoadedPlugin {
  return { name: 'same', path, source: 'builtin', manifest: { name: 'same' }, dispose };
}

for (const outcome of ['success', 'Error', 'false'] as const) {
  test(`W5 plugin cancellation drains same-key publication displaced during rebuild with ${outcome}`, async () => {
    const registry = new PluginRegistry();
    const target = plugin('/w5/original');
    registry.replaceAll([target]);
    const result = await registry.beginDeletion(target);
    assert.equal(result.status, 'authorized');
    if (result.status !== 'authorized') throw new Error('Expected original authorization');
    const entered = gate(), rebuildRelease = gate(), closeEntered = gate(), closeRelease = gate();
    const refusal = outcome === 'Error' ? new Error('original displaced instance refusal') : false;
    let closes = 0, rebuilds = 0, finishingSettled = false;
    const concurrent = plugin('/w5/concurrent', async () => {
      closes++;
      closeEntered.release();
      await closeRelease.promise;
      if (outcome !== 'success') throw refusal;
    });
    const fresh = plugin(target.path);
    const finishing = result.authorization.finish('cancelled', async () => {
      rebuilds++;
      entered.release();
      await rebuildRelease.promise;
      return [fresh];
    }).then(() => ({ rejected: false, reason: undefined as unknown }), reason => ({ rejected: true, reason }));
    void finishing.then(() => { finishingSettled = true; });
    await entered.promise;
    registry.replaceAll([concurrent]);
    const lease = registry.acquire();
    assert.equal(lease.plugins[0], concurrent);
    rebuildRelease.release();
    let disposal: Promise<unknown> | undefined;
    try {
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.deepEqual(registry.list(), [fresh]);
      assert.equal(finishingSettled, false, 'Original cancellation must own displaced publication cleanup');
      assert.equal(closes, 0, 'Original lease retains the displaced resource');
      const releasing = lease.release();
      await closeEntered.promise;
      assert.equal(closes, 1);
      assert.equal(finishingSettled, false, 'Cancellation must wait for original displaced disposer');
      let disposalSettled = false;
      disposal = registry.dispose().then(() => undefined, reason => reason);
      void disposal.then(() => { disposalSettled = true; });
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(disposalSettled, false);
      closeRelease.release();
      await releasing.catch(() => undefined);
      const finished = await finishing;
      assert.equal(finished.rejected, outcome !== 'success');
      assert.equal(finished.reason, outcome === 'success' ? undefined : refusal);
      await disposal;
      assert.equal(registry.state, outcome === 'success' ? 'disposed' : 'draining');
      assert.equal(registry.isDisposed(concurrent), outcome === 'success');
      assert.equal(registry.isDisposed(fresh), true);
      assert.equal(registry.isDeletionFenced(target), outcome !== 'success');
      assert.equal(closes, 1);
      assert.equal(rebuilds, 1);
    } finally {
      rebuildRelease.release();
      closeRelease.release();
      await lease.release().catch(() => undefined);
      await finishing;
      await (disposal ?? registry.dispose().catch(() => undefined));
    }
  });
}
