import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

for (const operation of ['stop', 'killAll', 'killForAgent'] as const) {
  for (const cut of ['admission', 'provider'] as const) {
    test(`W5 task ${operation} drains its admitted pending start held at ${cut}`, async () => {
      assert.ok(process.env.W5_ARTIFACT_ROOT);
      const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'start-stop-'));
      const store = new JsonFileBackgroundTaskSnapshotStore({ filePath: join(root, 'state.json') });
      const entered = gate(), release = gate(), closeEntered = gate(), closeRelease = gate(), exit = gate();
      let starts = 0, closes = 0, completions = 0, writes = 0, stopped = false;
      const write = store.write.bind(store);
      store.write = async snapshot => {
        if (++writes === 1 && cut === 'admission') { entered.release(); await release.promise; }
        await write(snapshot);
      };
      const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(root, 'output'),
        onCompletion() { completions++; }, shell: { async start() {
          starts++;
          if (cut === 'provider') { entered.release(); await release.promise; }
          return { exit: exit.promise.then(() => ({ exitCode: null, exitSignal: 'SIGTERM' })),
            async dispose() { closes++; closeEntered.release(); await closeRelease.promise; exit.release(); },
            terminate() { assert.fail('Original provider disposer owns termination'); } };
        } } });
      const starting = runtime.start({ command: 'controlled', cwd: root, agentId: 'owner', sessionId: 'session' });
      await entered.promise;
      const admitted = runtime.list()[0];
      assert.equal(admitted.status, 'pending');
      await assert.rejects(runtime.stop(admitted.taskId, {}, { sessionId: 'foreign' }), /Unknown taskId/);
      if (operation === 'killForAgent') {
        await runtime.killForAgent('other');
        assert.equal(closes, 0);
      }
      const stopping = (operation === 'stop' ? runtime.stop(admitted.taskId)
        : operation === 'killForAgent' ? runtime.killForAgent('owner') : runtime.killAll())
        .then(() => { stopped = true; });
      try {
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(stopped, false, 'A pending admitted start is still owned by this stop');
        assert.equal(closes, 0);
        release.release();
        await starting;
        await closeEntered.promise;
        assert.equal(stopped, false, 'Stop must wait original provider drain');
        assert.equal(starts, 1);
        assert.equal(closes, 1);
        closeRelease.release();
        await stopping;
        await store.flush();
        assert.equal(runtime.get(admitted.taskId)?.status, 'cancelled');
        assert.equal(store.load()[0].task.status, 'cancelled');
        assert.equal(completions, 1);
        await runtime.stop(admitted.taskId);
        assert.equal(closes, 1);
      } finally {
        release.release(); closeRelease.release(); exit.release();
        await starting;
        await stopping;
        await runtime.dispose();
      }
    });
  }
}

for (const cut of ['admission', 'provider'] as const) {
  test(`W5 task pending stop settles after original ${cut} startup refusal without waiting forever`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'start-stop-refusal-'));
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath: join(root, 'state.json') });
    const entered = gate(), release = gate();
    const failure = new Error('original startup refusal');
    let starts = 0, writes = 0, stopped = false;
    const write = store.write.bind(store);
    store.write = async snapshot => {
      if (++writes === 1 && cut === 'admission') { entered.release(); await release.promise; throw failure; }
      await write(snapshot);
    };
    const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(root, 'output'),
      shell: { async start() { starts++; entered.release(); await release.promise; throw failure; } } });
    const starting = runtime.start({ command: 'controlled', cwd: root, agentId: 'owner' })
      .then(value => value, error => error);
    await entered.promise;
    const admitted = runtime.list()[0];
    const stopping = runtime.stop(admitted.taskId).then(() => { stopped = true; });
    try {
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(stopped, false, 'Startup refusal is not yet settled');
      release.release();
      const result = await starting;
      await stopping;
      if (cut === 'admission') {
        assert.equal(result, failure);
        assert.equal(starts, 0);
        assert.deepEqual(runtime.list(), []);
      } else {
        assert.equal(runtime.get(admitted.taskId)?.status, 'failed');
        assert.equal(starts, 1);
      }
    } finally { release.release(); await starting; await stopping; await runtime.dispose(); }
  });
}
