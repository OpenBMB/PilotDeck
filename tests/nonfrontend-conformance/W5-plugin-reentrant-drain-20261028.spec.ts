import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

test('W5 plugin synchronous retirement reentry joins the original disposer exactly once', async () => {
  const registry = new PluginRegistry();
  const entered = gate();
  const held = gate();
  let calls = 0;
  let nested: Promise<void> | undefined;
  let retirement!: ReturnType<PluginRegistry['replaceAll']>;
  const plugin: PilotDeckLoadedPlugin = {
    name: 'reentrant', path: '/w5/reentrant', source: 'builtin', manifest: { name: 'reentrant' },
    dispose() {
      calls++;
      if (calls === 1) nested = retirement.disposeRemoved();
      entered.release();
      return held.promise;
    },
  };
  registry.replaceAll([plugin]);
  retirement = registry.replaceAll([]);
  const original = retirement.disposeRemoved();
  await entered.promise;
  let nestedSettled = false;
  void nested!.then(() => { nestedSettled = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(calls, 1);
    assert.equal(nestedSettled, false);
    assert.equal(registry.isDisposed(plugin), false);
  } finally {
    held.release();
    await Promise.all([original, nested]);
    await registry.dispose();
  }
  assert.equal(calls, 1);
  assert.equal(registry.isDisposed(plugin), true);
  assert.equal(registry.state, 'disposed');
});

for (const refusal of [new Error('original reentrant plugin refusal'), false]) {
  test(`W5 plugin retirement reentry into owner disposal retains ${refusal === false ? 'false' : 'Error'} without replay`, async () => {
    const registry = new PluginRegistry();
    const entered = gate();
    const held = gate();
    let calls = 0;
    let ownerDisposal: Promise<void> | undefined;
    let ownerResult: Promise<unknown> | undefined;
    const plugin: PilotDeckLoadedPlugin = {
      name: 'owner-reentrant', path: '/w5/owner-reentrant', source: 'builtin', manifest: { name: 'owner-reentrant' },
      dispose() {
        calls++;
        if (calls === 1) {
          ownerDisposal = registry.dispose();
          ownerResult = ownerDisposal.then(() => ({ fulfilled: true }), error => error);
        }
        entered.release();
        return held.promise.then(() => { throw refusal; });
      },
    };
    registry.replaceAll([plugin]);
    const retirement = registry.replaceAll([]);
    const original = retirement.disposeRemoved().then(() => ({ fulfilled: true }), error => error);
    await entered.promise;
    let ownerSettled = false;
    void ownerResult!.then(() => { ownerSettled = true; });
    try {
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(calls, 1);
      assert.equal(ownerSettled, false);
      assert.equal(registry.state, 'draining');
      assert.throws(() => registry.acquire(), /draining/);
      assert.throws(() => registry.replaceAll([]), /draining/);
    } finally {
      held.release();
      await Promise.all([original, ownerResult]);
    }
    assert.equal(await original, refusal);
    const result = await ownerResult;
    assert.ok(result === refusal || result instanceof AggregateError && result.errors.every(error => error === refusal));
    await assert.rejects(registry.dispose(), error => error === result);
    assert.equal(calls, 1);
    assert.equal(registry.isDisposed(plugin), false);
    assert.equal(registry.state, 'draining');
    assert.equal(registry.findDeletionCandidates(plugin)[0], plugin);
  });
}
