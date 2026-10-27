import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileSessionStore, createSessionStoreFromAdapter } from '../../packages/sdk/src/session-store.js';

for (const kind of ['adapter', 'file']) {
  test(`SDK ${kind} mirror append retains admitted entries and key while queued`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w6-store-admission-'));
    const key = { projectKey: 'original-project', sessionId: 'original-session' };
    let heldSnapshot, release, enter;
    const held = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { enter = resolve; });
    const records = new Map();
    const storageKey = value => JSON.stringify(value);
    let writes = 0;
    const adapter = {
      async read(value) { return structuredClone(records.get(storageKey(value)) ?? null); },
      async write(snapshot) {
        writes++;
        if (writes === 1) { heldSnapshot = structuredClone(snapshot); enter(); await held; }
        records.set(storageKey(snapshot.key), structuredClone(snapshot));
      },
    };
    const store = kind === 'adapter' ? createSessionStoreFromAdapter(adapter) : new FileSessionStore({ rootDir: root });
    let first, second;
    try {
      if (kind === 'file') {
        const nativeWrite = store.writeSnapshotAtPath.bind(store);
        store.writeSnapshotAtPath = async (path, snapshot) => {
          writes++;
          if (writes === 1) { heldSnapshot = structuredClone(snapshot); enter(); await held; }
          return nativeWrite(path, snapshot);
        };
      }
      first = store.append(key, [{ type: 'sdk_event', uuid: 'first', payload: { text: 'first' } }]);
      await entered;
      const admittedKey = { ...key };
      const entries = [{ type: 'sdk_event', uuid: 'second', payload: { text: 'original' } }];
      second = store.append(admittedKey, entries);
      admittedKey.projectKey = 'late-project'; admittedKey.sessionId = 'late-session';
      entries[0].payload.text = 'late'; entries.push({ type: 'sdk_event', uuid: 'late-added' });
      release(); await Promise.all([first, second]);
      assert.deepEqual(heldSnapshot.entries.map(entry => entry.uuid), ['first']);
      assert.deepEqual(await store.load(key), [
        { type: 'sdk_event', uuid: 'first', payload: { text: 'first' } },
        { type: 'sdk_event', uuid: 'second', payload: { text: 'original' } },
      ]);
      assert.equal(await store.load(admittedKey), null);
      assert.equal(entries[0].payload.text, 'late'); assert.equal(entries.length, 2);
      console.log('W6_SDK_STORE_ADMISSION ' + JSON.stringify({ kind, writes,
        originalKeyAndEntriesRetained: true, callerMutationsPreserved: true }));
    } finally { release(); await Promise.allSettled([first, second]); await rm(root, { recursive: true, force: true }); }
  });
}
