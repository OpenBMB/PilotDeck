import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import type { DetachedShellRequest } from '../../src/tool/execution-world/DetachedShellPort.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 4190 admitted task preserves original command and directory across native admission write', async t => {
  const home = await mkdtemp(join(root!, 'task-input-')), filePath = join(home, 'state.json');
  const store = new JsonFileBackgroundTaskSnapshotStore({ filePath }), entered = deferred(), release = deferred();
  const write = store.write.bind(store); let writes = 0;
  store.write = async snapshot => { writes++; if (writes === 1) { entered.resolve(); await release.promise; } await write(snapshot); };
  const requests: DetachedShellRequest[] = [];
  const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(home, 'output'),
    shell: { async start(request) { requests.push({ ...request, env: { ...request.env } }); return {
      exit: Promise.resolve({ exitCode: 0, exitSignal: null }), terminate() { assert.fail('Controlled child already exited'); },
    }; } } });
  const input = { command: 'original-command', cwd: home, env: { W5_TASK_VALUE: 'original' }, sessionId: 'original-session', agentId: 'original-agent' };
  const pending = runtime.start(input);
  try {
    await entered.promise; assert.equal(requests.length, 0);
    const admitted = runtime.list()[0]; assert.ok(admitted); assert.equal(admitted.command, 'original-command');
    input.command = 'late-command'; input.cwd = join(home, 'late'); input.env.W5_TASK_VALUE = 'late';
    input.sessionId = 'late-session'; input.agentId = 'late-agent';
    release.resolve(); const task = await pending; await runtime.wait(task.taskId); await store.flush();
    const cold = new JsonFileBackgroundTaskSnapshotStore({ filePath }).load();
    assert.equal(cold.length, 1); assert.equal(cold[0]?.task.command, 'original-command'); assert.equal(cold[0]?.task.cwd, home);
    assert.equal(cold[0]?.task.sessionId, 'original-session'); assert.equal(cold[0]?.task.agentId, 'original-agent');
    assert.equal(cold[0]?.task.status, 'completed'); assert.equal(requests.length, 1);
    t.diagnostic(JSON.stringify({ stored_command: cold[0]?.task.command, provider_command: requests[0]?.command,
      stored_cwd: cold[0]?.task.cwd, provider_cwd: requests[0]?.cwd, provider_env: requests[0]?.env?.W5_TASK_VALUE,
      writes, starts: requests.length, status: cold[0]?.task.status }));
    assert.equal(requests[0]?.command, 'original-command', 'Provider effect must match the original admitted and persisted task command');
    assert.equal(requests[0]?.cwd, home); assert.equal(requests[0]?.env?.W5_TASK_VALUE, 'original');
  } finally { release.resolve(); await pending; await runtime.dispose(); }
});
