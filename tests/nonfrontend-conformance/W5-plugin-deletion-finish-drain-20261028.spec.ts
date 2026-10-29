import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

function plugin(dispose?: () => Promise<void>): PilotDeckLoadedPlugin {
  return { name: 'owned', path: '/w5/deletion-finish', source: 'builtin', manifest: { name: 'owned' }, dispose };
}

async function authorize(registry: PluginRegistry) {
  registry.replaceAll([plugin()]);
  const result = await registry.beginDeletion({ name: 'owned', path: '/w5/deletion-finish' });
  assert.equal(result.status, 'authorized');
  if (result.status !== 'authorized') throw new Error('Expected original deletion authorization');
  return result.authorization;
}

test('W5 plugin deletion authorization cannot rebuild or finish after registry disposal', async () => {
  const registry = new PluginRegistry();
  const authorization = await authorize(registry);
  await registry.dispose();
  let rebuilds = 0;
  await assert.rejects(authorization.finish('cancelled', async () => { rebuilds++; return [plugin()]; }), /registry is disposed/);
  await assert.rejects(authorization.finish('deleted'), /registry is disposed/);
  assert.equal(rebuilds, 0);
  assert.deepEqual(registry.list(), []);
  assert.equal(registry.state, 'disposed');
  assert.equal(registry.isDeletionFenced(authorization.target), true);
});

test('W5 plugin registry disposal drains admitted deletion rebuild and its fresh disposer', async () => {
  const registry = new PluginRegistry();
  const authorization = await authorize(registry);
  const entered = gate(), rebuildRelease = gate(), closeEntered = gate(), closeRelease = gate();
  let rebuilds = 0, closes = 0, disposalSettled = false;
  const fresh = plugin(async () => { closes++; closeEntered.release(); await closeRelease.promise; });
  const finishing = authorization.finish('cancelled', async () => {
    rebuilds++; entered.release(); await rebuildRelease.promise; return [fresh];
  });
  await entered.promise;
  const disposing = registry.dispose();
  void disposing.then(() => { disposalSettled = true; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(disposalSettled, false, 'Registry cannot finish while admitted reconstruction is held');
    assert.equal(registry.state, 'draining');
    assert.throws(() => registry.acquire(), /draining/);
    rebuildRelease.release();
    await finishing;
    await closeEntered.promise;
    assert.equal(disposalSettled, false);
    assert.equal(closes, 1);
  } finally {
    rebuildRelease.release(); closeRelease.release();
    await finishing;
    await disposing;
  }
  assert.equal(rebuilds, 1);
  assert.equal(closes, 1);
  assert.equal(registry.isDisposed(fresh), true);
  assert.deepEqual(registry.list(), []);
  assert.equal(registry.state, 'disposed');
});

test('W5 plugin registry disposal retains admitted reconstruction refusal without retry', async () => {
  const registry = new PluginRegistry();
  const authorization = await authorize(registry);
  const entered = gate(), release = gate();
  const failure = new Error('original reconstruction refusal');
  let rebuilds = 0, settled = false;
  const finishing = authorization.finish('cancelled', async () => {
    rebuilds++; entered.release(); await release.promise; throw failure;
  }).then(() => undefined, error => error);
  await entered.promise;
  const disposing = registry.dispose().then(() => undefined, error => error);
  void disposing.then(() => { settled = true; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false);
  } finally { release.release(); }
  assert.equal(await finishing, failure);
  assert.equal(await disposing, failure);
  await assert.rejects(registry.dispose(), error => error === failure);
  await assert.rejects(authorization.finish('cancelled', async () => { rebuilds++; return [plugin()]; }), /registry is draining/);
  assert.equal(rebuilds, 1);
  assert.equal(registry.state, 'draining');
  assert.equal(registry.isDeletionFenced(authorization.target), true);
});
