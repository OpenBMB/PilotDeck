import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

async function rejectsOriginal(promise, original) {
  const [result] = await Promise.allSettled([promise]);
  assert.equal(result.status, 'rejected');
  assert.strictEqual(result.reason, original);
}

for (const [label, reason] of [['Error', new Error('W4 original rename identity')], ['false', false]]) {
  test(`W4 task native ${label} refusal is the exact cached dispose and flush reason without replay`, async () => {
    const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'strict-reason-'));
    const filePath = join(root, 'tasks.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    let finish;
    const exit = new Promise(resolve => { finish = resolve; });
    let starts = 0, completed = 0, renames = 0;
    const diagnostics = [];
    const runtime = new BackgroundTaskRuntime({ projectId: root, diskSpillDir: join(root, 'output'), snapshotStore: store,
      shell: { async start() { starts++; return { exit, terminate() { assert.fail('Already exited'); } }; } },
      onCompletion() { completed++; }, onDiagnostic(error) { diagnostics.push(error); } });
    const nativeRename = fs.promises.rename;
    try {
      const task = await runtime.start({ command: 'controlled', cwd: root });
      const before = await readFile(filePath);
      fs.promises.rename = async (from, to) => {
        if (String(to) === filePath) { renames++; throw reason; }
        return nativeRename(from, to);
      };
      syncBuiltinESMExports();
      finish({ exitCode: 0, exitSignal: null });
      await runtime.wait(task.taskId);
      assert.strictEqual(diagnostics[0], reason);
      const disposal = runtime.dispose();
      assert.strictEqual(runtime.dispose(), disposal);
      await rejectsOriginal(disposal, reason);
      await rejectsOriginal(runtime.dispose(), reason);
      await rejectsOriginal(store.flush(), reason);
      assert.ok((await readFile(filePath)).equals(before));
      assert.equal(new JsonFileBackgroundTaskSnapshotStore({ filePath }).load()[0].task.status, 'running');
      assert.deepEqual({ starts, completed, renames }, { starts: 1, completed: 0, renames: 1 });
    } finally {
      finish({ exitCode: 0, exitSignal: null });
      await runtime.dispose().catch(() => undefined);
      fs.promises.rename = nativeRename;
      syncBuiltinESMExports();
    }
  });
}
