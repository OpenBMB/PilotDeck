import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1860 native task disposal retains exact failed flush receipt and draining admission after child settlement', async () => {
  for (const reason of [new Error('original final flush refusal'), undefined]) {
    const home: string = await mkdtemp(join(root!, 'task-dispose-flush-'));
    const filePath = join(home, 'state.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    let finish!: (result: { exitCode: number; exitSignal: null }) => void;
    const exit = new Promise<{ exitCode: number; exitSignal: null }>(resolve => { finish = resolve; });
    let enters!: () => void, release!: () => void, starts = 0, signals = 0, completions = 0, flushes = 0;
    const entered = new Promise<void>(resolve => { enters = resolve; }), gate = new Promise<void>(resolve => { release = resolve; });
    const runtime: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store, diskSpillDir: join(home, 'output'),
      shell: { async start() { starts++; return { exit, terminate() { signals++; } }; } } });
    const subscription = runtime.subscribeCompletionEvents(() => { completions++; });
    const originalFlush = store.flush.bind(store);
    let disposal: Promise<void> | undefined;
    try {
      const task = await runtime.start({ command: 'injected-only', cwd: home, sessionId: 'original-session' });
      finish({ exitCode: 0, exitSignal: null }); await runtime.wait(task.taskId); await originalFlush();
      assert.equal(completions, 1); assert.equal(runtime.get(task.taskId)?.status, 'completed');
      const bytes = await readFile(filePath), mtime = (await stat(filePath)).mtimeMs;
      store.flush = async () => { flushes++; enters(); await gate; throw reason; };
      const admittedDisposal = runtime.dispose(); disposal = admittedDisposal; assert.equal(runtime.dispose(), disposal);
      const observed = admittedDisposal.then(() => ({ rejected: false, reason: null as unknown }), (error: unknown) => ({ rejected: true, reason: error }));
      await entered; let settled = false; void observed.then(() => { settled = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
      assert.equal(subscription.active, true);
      await assert.rejects(runtime.start({ command: 'late', cwd: home }), /draining/);
      assert.throws(() => runtime.subscribeCompletionEvents(() => {}), /draining/);
      release(); const failure = await observed; assert.equal(failure.rejected, true); assert.equal(failure.reason, reason);
      assert.equal(runtime.dispose(), disposal);
      const repeated = await runtime.dispose().then(() => null, (error: unknown) => ({ error })); assert.ok(repeated); assert.equal(repeated.error, reason);
      assert.equal(flushes, 1); assert.equal(starts, 1); assert.equal(signals, 0); assert.equal(completions, 1);
      assert.equal(subscription.active, true, 'failed final flush does not confirm subscriber-owner disposal');
      subscription.dispose(); assert.equal(subscription.active, false);
      assert.equal(runtime.get(task.taskId)?.status, 'completed');
      assert.ok((await readFile(filePath)).equals(bytes)); assert.equal((await stat(filePath)).mtimeMs, mtime);
    } finally {
      release(); finish({ exitCode: 0, exitSignal: null }); subscription.dispose();
      await disposal?.catch(() => {}); store.flush = originalFlush; await originalFlush();
    }
  }
});
