import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FileSessionStore, InMemorySessionStore, importSessionToStore } from '../../packages/sdk/src/session-store.ts';

for (const kind of ['memory', 'file']) {
  test(`SDK ${kind} batched import retains all admitted entries across append waits`, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'w6-store-batch-'));
    const store = kind === 'memory' ? new InMemorySessionStore() : new FileSessionStore({ rootDir: directory });
    const key = { projectKey: 'original-project', sessionId: 'original-session' };
    const entries = [1, 2, 3].map(index => ({ type: 'sdk_event', uuid: 'original-' + index,
      payload: { value: 'original-' + index } }));
    const original = structuredClone(entries), append = store.append.bind(store);
    let entered, release;
    const first = new Promise(resolve => { entered = resolve; });
    const resume = new Promise(resolve => { release = resolve; });
    const batches = [];
    store.append = async (target, batch) => {
      batches.push(structuredClone(batch));
      await append(target, batch);
      if (batches.length === 1) { entered(); await resume; }
    };
    const options = { projectKey: key.projectKey, batchSize: 1 };
    const pending = importSessionToStore(key.sessionId, store, entries, options);
    try {
      await first;
      entries[1].payload.value = 'caller-replaced';
      entries.splice(2, 1, { type: 'sdk_event', uuid: 'caller-replaced', payload: {} });
      entries.push({ type: 'sdk_event', uuid: 'caller-extra', payload: {} });
      options.projectKey = 'caller-project'; options.batchSize = 20;
      const caller = structuredClone(entries);
      release(); await pending;
      assert.deepEqual(await store.load(key), original);
      assert.deepEqual(batches, original.map(entry => [entry]));
      assert.deepEqual(entries, caller);
      assert.equal(await store.load({ ...key, projectKey: 'caller-project' }), null);
      console.log('W6_SDK_BATCH_ADMISSION ' + JSON.stringify({ kind, batches: batches.length,
        originalEntries: original.length, callerEntries: entries.length, originalScopeRetained: true }));
    } finally { release(); await pending; await rm(directory, { recursive: true, force: true }); }
  });
}
