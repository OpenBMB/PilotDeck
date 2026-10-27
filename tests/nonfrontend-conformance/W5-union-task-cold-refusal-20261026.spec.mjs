import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createNodeDetachedShellPort } from '../../src/tool/execution-world/DetachedShellPort.js';

for (const afterWrite of [false, true]) {
  test(`native task terminal snapshot refusal afterWrite=${afterWrite} cold restores output without shell replay or completion resend`, async () => {
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-cold-'));
    const filePath = join(home, 'tasks.json'), diskSpillDir = join(home, 'output');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    const write = store.write.bind(store), nativeShell = createNodeDetachedShellPort();
    const original = Object.assign(new Error('Original terminal snapshot ACK unavailable'), { code: 'RESULT_UNKNOWN' });
    let starts = 0, completions = 0, terminalWrites = 0, taskId;
    const diagnostics = [];
    store.write = async snapshot => {
      if (snapshot.task.status === 'completed') {
        terminalWrites++;
        if (afterWrite) await write(snapshot);
        throw original;
      }
      await write(snapshot);
    };
    const runtime = new BackgroundTaskRuntime({ projectId: home, diskSpillDir, snapshotStore: store,
      shell: { async start(input) { starts++; return nativeShell.start(input); } },
      onCompletion() { completions++; }, onDiagnostic(error) { diagnostics.push(error); } });
    try {
      const task = await runtime.start({ command: 'printf task-output; sleep 0.1', cwd: home, sessionId: 's' });
      taskId = task.taskId;
      await runtime.wait(taskId);
      assert.equal(runtime.get(taskId).status, 'completed');
      assert.deepEqual({ starts, completions, terminalWrites }, { starts: 1, completions: 0, terminalWrites: 1 });
      assert.ok(diagnostics.includes(original));
    } finally { await runtime.dispose(); }
    const persisted = JSON.parse(await readFile(filePath, 'utf8')).tasks;
    assert.equal(persisted.length, 1);
    assert.equal(persisted[0].task.status, afterWrite ? 'completed' : 'running');
    const coldStore = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    const cold = new BackgroundTaskRuntime({ projectId: home, diskSpillDir, snapshotStore: coldStore,
      shell: { async start() { starts++; assert.fail('Cold recovery must not restart an admitted task'); } },
      onCompletion() { completions++; } });
    try {
      const restored = cold.get(taskId);
      assert.equal(restored.status, afterWrite ? 'completed' : 'unknown');
      assert.equal(cold.getOutput(taskId, 0, 100).content, 'task-output');
      const waited = await cold.wait(taskId);
      assert.equal(waited.outcome, afterWrite ? 'completed' : 'unknown');
      if (!afterWrite) await assert.rejects(cold.stop(taskId), /unknown restored state/);
      assert.deepEqual({ starts, completions, terminalWrites }, { starts: 1, completions: 0, terminalWrites: 1 });
    } finally { await cold.dispose(); }
    assert.equal(new JsonFileBackgroundTaskSnapshotStore({ filePath }).load()[0].task.status, afterWrite ? 'completed' : 'unknown');
  });
}
