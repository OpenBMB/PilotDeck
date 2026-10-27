import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FileSessionStore, InMemorySessionStore, importSessionToStore } from '../../packages/sdk/src/session-store.ts';

for (const kind of ['memory', 'file']) {
  for (const batchSize of [NaN, Infinity, -Infinity]) {
    test(`SDK ${kind} import rejects nonfinite batchSize=${batchSize} before append`, async () => {
      const directory = await mkdtemp(join(tmpdir(), 'w6-batch-size-'));
      try {
        const store = kind === 'memory' ? new InMemorySessionStore() : new FileSessionStore({ rootDir: directory });
        const key = { projectKey: 'project', sessionId: 'session' };
        await store.append(key, [{ type: 'sdk_event', uuid: 'original' }]);
        const append = store.append.bind(store); let appends = 0;
        store.append = async (...args) => { appends++; await append(...args); };
        let failure;
        try { await importSessionToStore('session', store, [{ type: 'sdk_event', uuid: 'incoming' }], { projectKey: 'project', batchSize }); }
        catch (error) { failure = error; }
        const entries = await store.load(key);
        console.log('W6_SDK_BATCH_SIZE ' + JSON.stringify({ kind, batchSize: String(batchSize),
          code: failure?.code ?? null, appends, uuids: entries.map(entry => entry.uuid) }));
        assert.equal(failure?.code, 'SESSION_STORE_INVALID');
        assert.equal(appends, 0);
        assert.deepEqual(entries.map(entry => entry.uuid), ['original']);
      } finally { await rm(directory, { recursive: true, force: true }); }
    });
  }
}
