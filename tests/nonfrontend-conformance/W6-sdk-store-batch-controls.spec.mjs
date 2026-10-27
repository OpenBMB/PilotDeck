import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemorySessionStore, importSessionToStore } from '../../packages/sdk/src/session-store.ts';

test('SDK batched import retains batch size, subpath, UUID deduplication and append order', async () => {
  const store = new InMemorySessionStore(), append = store.append.bind(store), calls = [];
  store.append = async (key, batch) => { calls.push({ key: structuredClone(key), batch: structuredClone(batch) }); await append(key, batch); };
  const entries = ['a', 'b', 'a', 'c', 'd'].map(uuid => ({ type: 'sdk_event', uuid }));
  await importSessionToStore('session', store, entries, { projectKey: 'project', subpath: 'child', batchSize: 2 });
  assert.deepEqual(calls.map(call => call.batch.map(entry => entry.uuid)), [['a', 'b'], ['a', 'c'], ['d']]);
  assert.ok(calls.every(call => call.key.projectKey === 'project' && call.key.sessionId === 'session' && call.key.subpath === 'child'));
  assert.deepEqual((await store.load({ projectKey: 'project', sessionId: 'session', subpath: 'child' })).map(entry => entry.uuid), ['a', 'b', 'c', 'd']);
  assert.equal(await store.load({ projectKey: 'project', sessionId: 'session' }), null);
});

test('SDK batched import preserves append refusal and never sends a later batch', async () => {
  const failure = new Error('original append refused'), calls = [];
  await assert.rejects(importSessionToStore('session', { append: async (_key, batch) => {
    calls.push(batch); if (calls.length === 2) throw failure;
  } }, ['a', 'b', 'c'].map(uuid => ({ type: 'sdk_event', uuid })), { projectKey: 'project', batchSize: 1 }),
  error => error === failure);
  assert.deepEqual(calls.map(batch => batch[0].uuid), ['a', 'b']);
});

test('SDK empty batched import performs no store append', async () => {
  let calls = 0;
  await importSessionToStore('session', { append: async () => { calls++; } }, [], { projectKey: 'project' });
  assert.equal(calls, 0);
});
