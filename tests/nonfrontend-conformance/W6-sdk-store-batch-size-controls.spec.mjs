import assert from 'node:assert/strict';
import test from 'node:test';
import { importSessionToStore } from '../../packages/sdk/src/session-store.ts';

test('SDK finite batch sizes preserve default, flooring and minimum-one behavior', async () => {
  const entries = Array.from({ length: 501 }, (_, index) => ({ type: 'sdk_event', uuid: String(index) }));
  for (const [batchSize, sizes] of [[undefined, [500, 1]], [2.9, [2, 1]], [0, [1, 1, 1]], [-3, [1, 1, 1]]]) {
    const batches = [], selected = batchSize === undefined ? entries : entries.slice(0, 3);
    await importSessionToStore('session', { append: async (key, batch) => batches.push({ key, batch }) }, selected,
      { projectKey: 'project', subpath: 'child', batchSize });
    assert.deepEqual(batches.map(row => row.batch.length), sizes);
    assert.deepEqual(batches.flatMap(row => row.batch), selected);
    assert.ok(batches.every(row => row.key.projectKey === 'project' && row.key.sessionId === 'session' && row.key.subpath === 'child'));
  }
});

test('SDK nonfinite batch option rejects even empty import before any append', async () => {
  let appends = 0;
  await assert.rejects(importSessionToStore('session', { append: async () => { appends++; } }, [],
    { projectKey: 'project', batchSize: NaN }), error => error.code === 'SESSION_STORE_INVALID');
  assert.equal(appends, 0);
});
