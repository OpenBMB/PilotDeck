import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore, type PersistedBackgroundTask } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

function snapshot(taskId: string): PersistedBackgroundTask {
  return {
    task: { taskId, type: 'local_bash', kind: 'bash', command: 'fixture', cwd: '/local', status: 'completed',
      completionStatusSentInAttachment: false, lastReportedTotalLines: 0, isBackgrounded: true,
      interrupted: false, startedAt: '2026-10-28T00:00:00.000Z', outputBytes: 0, exitCode: 0 },
    output: { totalBytes: 0, persisted: false },
  };
}

function observe(promise: Promise<void>) {
  return promise.then(() => ({ rejected: false, reason: undefined as unknown }),
    (reason: unknown) => ({ rejected: true, reason }));
}

for (const [label, reason] of [['error', new Error('original native rename refusal')], ['false', false]] as const) {
  test(`W5 task native flush retains ${label} rename refusal until a successor publishes`, async () => {
    const root = process.env.W5_ARTIFACT_ROOT;
    assert.ok(root);
    const home = await mkdtemp(join(root, 'snapshot-flush-'));
    const filePath = join(home, 'tasks.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    await store.write(snapshot('original'));
    const before = await readFile(filePath);
    const nativeRename = fs.promises.rename;
    let enter!: () => void;
    let release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    let renames = 0;
    fs.promises.rename = async (from, to) => {
      if (String(to) === filePath && ++renames === 1) {
        enter();
        await held;
        throw reason;
      }
      return nativeRename(from, to);
    };
    syncBuiltinESMExports();
    try {
      const writing = observe(store.write(snapshot('refused')));
      await entered;
      let settled = false;
      const flushing = observe(store.flush()).then(result => { settled = true; return result; });
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(settled, false);
      assert.ok((await readFile(filePath)).equals(before));
      release();
      assert.deepEqual(await writing, { rejected: true, reason });
      assert.deepEqual(await flushing, { rejected: true, reason });
      assert.deepEqual(await observe(store.flush()), { rejected: true, reason });
      assert.deepEqual(new JsonFileBackgroundTaskSnapshotStore({ filePath }).load(), [snapshot('original')]);
      await store.write(snapshot('successor'));
      await store.flush();
      assert.deepEqual(new JsonFileBackgroundTaskSnapshotStore({ filePath }).load(), store.load());
      assert.equal(renames, 2);
    } finally {
      release();
      fs.promises.rename = nativeRename;
      syncBuiltinESMExports();
    }
  });

  test(`W5 task runtime disposal retains native ${label} terminal write refusal without replay`, async () => {
    const root = process.env.W5_ARTIFACT_ROOT;
    assert.ok(root);
    const home = await mkdtemp(join(root, 'runtime-native-flush-'));
    const filePath = join(home, 'tasks.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    let finish!: (value: { exitCode: number; exitSignal: null }) => void;
    const exit = new Promise<{ exitCode: number; exitSignal: null }>(resolve => { finish = resolve; });
    let starts = 0;
    let completions = 0;
    const diagnostics: unknown[] = [];
    const runtime = new BackgroundTaskRuntime({ projectId: home, diskSpillDir: join(home, 'output'), snapshotStore: store,
      shell: { async start() { starts++; return { exit, terminate() { assert.fail('Settled child'); } }; } },
      onCompletion() { completions++; }, onDiagnostic(error) { diagnostics.push(error); } });
    const nativeRename = fs.promises.rename;
    let renames = 0;
    let disposal: Promise<void> | undefined;
    try {
      const task = await runtime.start({ command: 'injected', cwd: home, sessionId: 'original-session' });
      const before = await readFile(filePath);
      fs.promises.rename = async (from, to) => {
        if (String(to) === filePath) { renames++; throw reason; }
        return nativeRename(from, to);
      };
      syncBuiltinESMExports();
      finish({ exitCode: 0, exitSignal: null });
      await runtime.wait(task.taskId);
      assert.deepEqual(diagnostics, [reason]);
      assert.equal(runtime.get(task.taskId)?.status, 'completed');
      assert.equal(completions, 0);
      disposal = runtime.dispose();
      assert.equal(runtime.dispose(), disposal);
      assert.deepEqual(await observe(disposal), { rejected: true, reason });
      assert.deepEqual(await observe(runtime.dispose()), { rejected: true, reason });
      await assert.rejects(runtime.start({ command: 'late', cwd: home }), /draining/);
      assert.ok((await readFile(filePath)).equals(before));
      const cold = new JsonFileBackgroundTaskSnapshotStore({ filePath }).load();
      assert.equal(cold[0].task.status, 'running');
      assert.equal(cold[0].task.taskId, task.taskId);
      assert.equal(cold[0].task.sessionId, 'original-session');
      assert.deepEqual({ starts, completions, renames }, { starts: 1, completions: 0, renames: 1 });
    } finally {
      finish({ exitCode: 0, exitSignal: null });
      await disposal?.catch(() => undefined);
      fs.promises.rename = nativeRename;
      syncBuiltinESMExports();
    }
  });
}
