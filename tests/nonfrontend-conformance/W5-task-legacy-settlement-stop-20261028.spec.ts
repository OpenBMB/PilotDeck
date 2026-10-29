import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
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
  for (const outcome of ['success', 'Error', 'false'] as const) {
    test(`W5 legacy task ${operation} waits terminal settlement with ${outcome}`, async () => {
      assert.ok(process.env.W5_ARTIFACT_ROOT);
      const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'legacy-settlement-stop-'));
      const filePath = join(root, 'state.json');
      const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
      const entered = gate(), release = gate(), exited = gate();
      const reason = outcome === 'Error' ? new Error('original terminal publication refusal') : false;
      const diagnostics: unknown[] = [];
      let starts = 0, completions = 0, terminalWrites = 0, stopped = false;
      const write = store.write.bind(store);
      store.write = async snapshot => {
        if (snapshot.task.status === 'completed') {
          terminalWrites++;
          entered.release();
          await release.promise;
          if (outcome !== 'success') throw reason;
        }
        await write(snapshot);
      };
      const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(root, 'output'),
        onDiagnostic(error) { diagnostics.push(error); }, onCompletion() { completions++; },
        shell: { async start() { starts++; return {
          exit: exited.promise.then(() => ({ exitCode: 0, exitSignal: null })),
          terminate() { assert.fail('Already exited legacy child must not receive a new signal'); }
        }; } } });
      const task = await runtime.start({ command: 'controlled-legacy', cwd: root,
        agentId: 'owner', sessionId: 'session' });
      exited.release();
      await entered.promise;
      const before = await readFile(filePath);
      assert.equal(runtime.get(task.taskId)?.status, 'completed');
      assert.equal(store.load()[0].task.status, 'running');
      await assert.rejects(runtime.stop(task.taskId, {}, { sessionId: 'foreign' }), /Unknown taskId/);
      await runtime.killForAgent('other');
      const stopping = (operation === 'stop' ? runtime.stop(task.taskId)
        : operation === 'killAll' ? runtime.killAll() : runtime.killForAgent('owner'))
        .then(() => { stopped = true; });
      try {
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(stopped, false, 'Original terminal settlement still owns in-flight work');
        assert.equal(completions, 0);
        assert.equal(terminalWrites, 1);
        release.release();
        await stopping;
        await runtime.dispose();
        assert.equal(starts, 1);
        assert.equal(terminalWrites, 1);
        assert.equal(runtime.get(task.taskId)?.status, 'completed');
        assert.equal(runtime.get(task.taskId)?.interrupted, false);
        assert.equal(completions, outcome === 'success' ? 1 : 0);
        assert.deepEqual(diagnostics, outcome === 'success' ? [] : [reason]);
        assert.equal(store.load()[0].task.status, outcome === 'success' ? 'completed' : 'running');
        if (outcome !== 'success') assert.ok((await readFile(filePath)).equals(before));
        await runtime.stop(task.taskId);
        assert.equal(terminalWrites, 1);
      } finally { release.release(); await stopping; await runtime.dispose(); }
    });
  }
}
