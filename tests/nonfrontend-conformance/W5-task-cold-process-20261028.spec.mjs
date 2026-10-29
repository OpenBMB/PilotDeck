import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createNodeDetachedShellPort } from '../../src/tool/execution-world/DetachedShellPort.js';

for (const afterWrite of [false, true]) {
  test(`W5 separate process task recovery after terminal snapshot ACK loss afterWrite=${afterWrite}`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-cold-'));
    const filePath = join(home, 'tasks.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
    const write = store.write.bind(store);
    const nativeShell = createNodeDetachedShellPort();
    const original = Object.assign(new Error('Original terminal snapshot ACK unavailable'), { code: 'RESULT_UNKNOWN' });
    let starts = 0;
    let completions = 0;
    let terminalWrites = 0;
    const diagnostics = [];
    store.write = async snapshot => {
      if (snapshot.task.status === 'completed') {
        terminalWrites++;
        if (afterWrite) await write(snapshot);
        throw original;
      }
      await write(snapshot);
    };
    const runtime = new BackgroundTaskRuntime({ projectId: home, diskSpillDir: join(home, 'output'), snapshotStore: store,
      shell: { async start(input) { starts++; return nativeShell.start(input); } },
      onCompletion() { completions++; }, onDiagnostic(error) { diagnostics.push(error); } });
    let taskId;
    try {
      const task = await runtime.start({ command: 'printf task-output; sleep 0.1', cwd: home,
        sessionId: 'cold-session', agentId: 'cold-agent' });
      taskId = task.taskId;
      await runtime.wait(taskId);
      assert.equal(runtime.get(taskId).status, 'completed');
      assert.deepEqual({ starts, completions, terminalWrites }, { starts: 1, completions: 0, terminalWrites: 1 });
      assert.ok(diagnostics.includes(original));
    } finally {
      await runtime.dispose();
    }
    const persisted = JSON.parse(await readFile(filePath, 'utf8')).tasks;
    assert.equal(persisted.length, 1);
    assert.equal(persisted[0].task.status, afterWrite ? 'completed' : 'running');
    const worker = fileURLToPath(new URL('./fixtures/W5-task-cold-process-20261028.mjs', import.meta.url));
    const child = spawn(process.execPath, [worker, home, taskId, afterWrite ? 'completed' : 'unknown', String(process.pid)],
      { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', bytes => { stdout += bytes; });
    child.stderr.on('data', bytes => { stderr += bytes; });
    const exit = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => resolve({ code, signal }));
    });
    await writeFile(join(home, 'worker-stdout.log'), stdout);
    await writeFile(join(home, 'worker-stderr.log'), stderr);
    assert.deepEqual(exit, { code: 0, signal: null }, stdout + stderr);
    const cold = JSON.parse(await readFile(join(home, 'cold-observation.json'), 'utf8'));
    assert.equal(cold.pid, child.pid);
    assert.notEqual(cold.pid, process.pid);
    assert.equal(cold.parentPid, process.pid);
    assert.deepEqual({ starts: cold.starts, completions: cold.completions }, { starts: 0, completions: 0 });
    await writeFile(join(home, 'observation.json'), JSON.stringify({ afterWrite, parentPid: process.pid,
      starts, completions, terminalWrites, originalDiagnosticIdentity: diagnostics.includes(original),
      diskStatusBeforeCold: persisted[0].task.status, workerExit: exit, cold }, null, 2) + '\n');
  });
}
