import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginDeletionBarrier } from '../../src/cli/PluginDeletionBarrier.ts';

const target = { pluginName: 'held', pluginPath: '/owned/plugins/held' };
const gate = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('W6 internal deletion barrier seals before yielding and grants exact owner binding only after drain', async () => {
  const drain = gate(); const finish = gate(); const runtime = {}; const calls = [];
  const ownerBinding = { projectKey: '/project', runtime, pluginGeneration: 7 };
  const barrier = new PluginDeletionBarrier(input => {
    calls.push(['seal', input]);
    return { bindings: [ownerBinding], drain() { calls.push(['drain']); return drain.promise; },
      async finish(outcome) { calls.push(['finish', outcome]); await finish.promise; } };
  });
  let granted = false;
  const pending = barrier.acquire(target).then(value => { granted = true; return value; });
  assert.equal(calls[0][0], 'seal');
  ownerBinding.pluginGeneration = 99;
  await assert.rejects(barrier.acquire(target), { code: 'result_unknown' });
  assert.equal(granted, false);
  drain.resolve(); const permit = await pending;
  assert.equal(permit.bindings[0].runtime, runtime);
  assert.equal(permit.bindings[0].pluginGeneration, 7);
  assert.ok(Object.isFrozen(permit.target));
  await assert.rejects(barrier.finish({ ...permit }, 'deleted'), { code: 'result_unknown' });
  const completion = barrier.finish(permit, 'deleted');
  assert.equal(barrier.finish(permit, 'deleted'), completion);
  await assert.rejects(barrier.finish(permit, 'cancelled'), { code: 'result_unknown' });
  await assert.rejects(barrier.acquire(target), { code: 'result_unknown' });
  finish.resolve(); await completion;
  await barrier.acquire(target);
  assert.equal(calls.filter(call => call[0] === 'finish').length, 1);
});

for (const stage of ['seal', 'drain', 'finish']) {
  test(`W6 internal deletion barrier retains unknown fence after ${stage} failure`, async () => {
    const original = new Error(stage); let finishes = 0;
    const barrier = new PluginDeletionBarrier(() => {
      if (stage === 'seal') throw original;
      return { bindings: [{ projectKey: '/project', runtime: {}, pluginGeneration: 2 }],
        async drain() { if (stage === 'drain') throw original; },
        async finish() { finishes++; throw original; } };
    });
    if (stage === 'finish') {
      const permit = await barrier.acquire(target);
      const completion = barrier.finish(permit, 'deleted');
      await assert.rejects(completion, error => error.code === 'result_unknown' && error.cause === original);
      assert.equal(barrier.finish(permit, 'deleted'), completion);
      assert.equal(finishes, 1);
    } else await assert.rejects(barrier.acquire(target), error => error.code === 'result_unknown' && error.cause === original);
    await assert.rejects(barrier.acquire(target), { code: 'result_unknown' });
  });
}

test('W6 internal barrier refuses empty owner coverage and invalid targets before granting deletion', async () => {
  let seals = 0;
  const barrier = new PluginDeletionBarrier(() => { seals++; return { bindings: [], async drain() {}, async finish() {} }; });
  await assert.rejects(barrier.acquire({ ...target, pluginPath: 'relative' }), { code: 'invalid_params' });
  assert.equal(seals, 0);
  await assert.rejects(barrier.acquire(target), { code: 'result_unknown' });
});
