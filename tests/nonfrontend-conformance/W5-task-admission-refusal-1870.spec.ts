import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1870 native task admission write refusal prevents shell effects and disposal drains exact original rejection', async () => {
  for (const reason of [new Error('original admission write refusal'), undefined]) {
    const home: string = await mkdtemp(join(root!, 'task-admission-refusal-'));
    const filePath = join(home, 'state.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    let release!: () => void, entered!: () => void, starts = 0, writes = 0, completions = 0;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { entered = resolve; });
    store.write = async () => { writes++; entered(); await gate; throw reason; };
    const runtime: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store,
      diskSpillDir: join(home, 'output'), shell: { async start(): Promise<never> { starts++; throw Error('No shell admission'); } },
      onCompletion() { completions++; } });
    try {
      const starting = runtime.start({ command: 'injected-only', cwd: home, sessionId: 'original-session' });
      const observed = starting.then(() => ({ rejected: false, reason: null as unknown }), (error: unknown) => ({ rejected: true, reason: error }));
      await ready; assert.equal(starts, 0); assert.equal(runtime.list({ status: 'pending' }).length, 1);
      const disposal = runtime.dispose(); assert.equal(runtime.dispose(), disposal);
      let disposed = false; void disposal.then(() => { disposed = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(disposed, false);
      await assert.rejects(runtime.start({ command: 'late', cwd: home }), /draining/);
      release(); const failure = await observed; assert.equal(failure.rejected, true); assert.equal(failure.reason, reason);
      await disposal; assert.deepEqual(runtime.list(), []); assert.deepEqual(store.load(), []);
      assert.equal(starts, 0); assert.equal(writes, 1); assert.equal(completions, 0);
      await assert.rejects(readFile(filePath), { code: 'ENOENT' });
    } finally { release(); await runtime.dispose(); }
  }
});

test('W5 1870 native task running write refusal terminates original child and disposal awaits its exact settlement', async () => {
  for (const reason of [new Error('original running write refusal'), undefined]) {
    const home: string = await mkdtemp(join(root!, 'task-running-refusal-'));
    const filePath = join(home, 'state.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    const originalWrite = store.write.bind(store);
    let writes = 0, starts = 0, completions = 0, finish!: (value: { exitCode: null; exitSignal: 'SIGTERM' }) => void;
    const exit = new Promise<{ exitCode: null; exitSignal: 'SIGTERM' }>(resolve => { finish = resolve; });
    const signals: NodeJS.Signals[] = [], diagnostics: unknown[] = [];
    store.write = async snapshot => { writes++; if (writes === 2) throw reason; await originalWrite(snapshot); };
    const runtime: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store,
      diskSpillDir: join(home, 'output'), shell: { async start() { starts++; return { exit, terminate(signal) { signals.push(signal); } }; } },
      onCompletion() { completions++; }, onDiagnostic(error) { diagnostics.push(error); } });
    try {
      const failure = await runtime.start({ command: 'injected-only', cwd: home, sessionId: 'original-session' })
        .then(() => ({ rejected: false, reason: null as unknown }), (error: unknown) => ({ rejected: true, reason: error }));
      assert.equal(failure.rejected, true); assert.equal(failure.reason, reason);
      assert.equal(starts, 1); assert.deepEqual(signals, ['SIGTERM']); assert.deepEqual(diagnostics, [reason]);
      const original = runtime.list()[0]; assert.ok(original); assert.equal(original.status, 'running'); assert.equal(original.interrupted, true);
      const before = await readFile(filePath), mtime = (await stat(filePath)).mtimeMs;
      assert.equal(JSON.parse(before.toString()).tasks[0].task.status, 'pending');
      const disposal = runtime.dispose(); let disposed = false; void disposal.then(() => { disposed = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(disposed, false); assert.equal(completions, 0);
      assert.ok((await readFile(filePath)).equals(before)); assert.equal((await stat(filePath)).mtimeMs, mtime);
      finish({ exitCode: null, exitSignal: 'SIGTERM' }); await disposal;
      assert.equal(runtime.get(original.taskId)?.status, 'cancelled'); assert.equal(completions, 1);
      assert.equal(starts, 1); assert.equal(signals.length, 2); assert.ok(signals.every(signal => signal === 'SIGTERM'));
      const cold = new JsonFileBackgroundTaskSnapshotStore({ filePath }).load();
      assert.equal(cold.length, 1); assert.equal(cold[0]?.task.taskId, original.taskId); assert.equal(cold[0]?.task.sessionId, 'original-session');
      assert.equal(cold[0]?.task.status, 'cancelled'); assert.equal(writes, 3);
    } finally { finish({ exitCode: null, exitSignal: 'SIGTERM' }); await runtime.dispose(); }
  }
});
