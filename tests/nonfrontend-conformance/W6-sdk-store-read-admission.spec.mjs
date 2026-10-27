import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FileSessionStore } from '../../packages/sdk/src/session-store.js';

for (const method of ['load', 'exportSession', 'listSubkeys']) {
  test(`SDK file mirror ${method} retains admitted key across native read`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w6-store-read-'));
    const store = new FileSessionStore({ rootDir: root });
    const original = { projectKey: 'original-project', sessionId: 'original-session' };
    const entries = [{ type: 'sdk_event', uuid: 'original', payload: { text: 'original' } }];
    let release, enter;
    const held = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { enter = resolve; });
    let reading;
    try {
      await store.append(original, entries);
      await store.append({ ...original, subpath: 'original-child' }, entries);
      const before = await store.exportSession(original);
      const nativeRead = store.readSnapshotAtPath.bind(store);
      store.readSnapshotAtPath = async (...args) => {
        enter(); await held; return nativeRead(...args);
      };
      const admitted = { ...original };
      reading = store[method](admitted);
      // Observe rejection immediately while retaining its original outcome.
      const outcome = reading.then(value => ({ value }), error => ({ error }));
      await entered;
      admitted.projectKey = 'late-project'; admitted.sessionId = 'late-session';
      release();
      const result = await outcome;
      assert.equal(result.error, undefined);
      assert.deepEqual(result.value, method === 'load' ? entries : method === 'exportSession' ? before : ['original-child']);
      assert.deepEqual(admitted, { projectKey: 'late-project', sessionId: 'late-session' });
      assert.deepEqual(await store.exportSession(original), before);
      assert.equal(await store.load(admitted), null);
      console.log('W6_SDK_STORE_READ_ADMISSION ' + JSON.stringify({ method, originalKeyRetained: true,
        nativeSnapshotUnchanged: true, callerMutationPreserved: true }));
    } finally { release(); await Promise.allSettled([reading]); await rm(root, { recursive: true, force: true }); }
  });
}
