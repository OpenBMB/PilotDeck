import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createNodeDetachedShellPort, type DetachedShellHandle } from '../../src/tool/execution-world/DetachedShellPort.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

for (const operation of ['stop', 'killForAgent'] as const) {
  test(`W5 native task ${operation} waits pending provider return and original process-group close receipt`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-pending-stop-'));
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath: join(root, 'state.json') });
    const native = createNodeDetachedShellPort();
    const entered = gate(), releaseStart = gate(), physicallyClosed = gate(), releaseReceipt = gate();
    let handle: DetachedShellHandle | undefined;
    let starts = 0, disposals = 0, completions = 0, stopped = false;
    const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(root, 'output'),
      onCompletion() { completions++; }, shell: { async start(request) {
        starts++;
        handle = await native.start(request);
        assert.ok(handle.pid);
        assert.ok(handle.dispose);
        const original = handle;
        entered.release();
        await releaseStart.promise;
        return { ...original, async dispose(options) {
          disposals++;
          await original.dispose!(options);
          physicallyClosed.release();
          await releaseReceipt.promise;
        } };
      } } });
    const starting = runtime.start({ command: 'exec sleep 60', cwd: root,
      agentId: 'native-owner', sessionId: 'native-session' });
    let stopping: Promise<void> | undefined;
    try {
      await entered.promise;
      const task = runtime.list()[0];
      assert.equal(task.status, 'pending');
      const pid = handle!.pid!;
      process.kill(pid, 0);
      process.kill(-pid, 0);
      stopping = (operation === 'stop' ? runtime.stop(task.taskId, { graceMs: 100 })
        : runtime.killForAgent('native-owner')).then(() => { stopped = true; });
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(stopped, false);
      assert.equal(disposals, 0);
      process.kill(pid, 0);
      releaseStart.release();
      await starting;
      await physicallyClosed.promise;
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
      assert.throws(() => process.kill(-pid, 0), { code: 'ESRCH' });
      assert.equal(stopped, false, 'Physical close does not replace original disposer acknowledgement');
      assert.equal(disposals, 1);
      releaseReceipt.release();
      await stopping;
      await runtime.dispose();
      assert.equal(runtime.get(task.taskId)?.status, 'cancelled');
      const restored = store.load()[0].task;
      assert.equal(restored.status, 'cancelled');
      assert.equal(restored.taskId, task.taskId);
      assert.equal(restored.sessionId, 'native-session');
      assert.equal(restored.agentId, 'native-owner');
      assert.equal(starts, 1);
      assert.equal(disposals, 1);
      assert.equal(completions, 1);
      await writeFile(join(root, 'observation.json'), JSON.stringify({ operation, pid,
        starts, disposals, completions, leaderAndGroupGoneBeforeReceipt: true,
        stoppedAfterOriginalReceipt: stopped, restored }, null, 2) + '\n');
    } finally {
      releaseStart.release(); releaseReceipt.release();
      await starting.catch(() => undefined);
      await handle?.dispose?.({ graceMs: 100 });
      await stopping;
      await runtime.dispose();
    }
  });
}
