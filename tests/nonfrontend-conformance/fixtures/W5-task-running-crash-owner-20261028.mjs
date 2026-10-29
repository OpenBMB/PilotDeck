import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BackgroundTaskRuntime } from '../../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createNodeDetachedShellPort } from '../../../src/tool/execution-world/DetachedShellPort.js';

const [home] = process.argv.slice(2);
const filePath = join(home, 'tasks.json');
const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
const shell = createNodeDetachedShellPort();
let starts = 0;
let completions = 0;
let providerExited = false;
setInterval(() => undefined, 1000);
const runtime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store,
  diskSpillDir: join(home, 'output'), shell: { async start(input) {
    starts++;
    const child = await shell.start(input);
    process.send({ phase: 'provider-started', pid: process.pid, childPid: child.pid });
    void child.exit.then(() => { providerExited = true; });
    return child;
  } }, onCompletion() { completions++; } });
const task = await runtime.start({
  command: 'printf task-output; while [ ! -f release-child ]; do sleep 0.05; done; : > child-released',
  cwd: home, sessionId: 'cold-session', agentId: 'cold-agent',
});
assert.equal(task.status, 'running');
const deadline = Date.now() + 5000;
for (;;) {
  await store.flush();
  const snapshot = JSON.parse(await readFile(filePath, 'utf8')).tasks[0];
  let output;
  try { output = await readFile(join(home, 'output', task.taskId + '.log'), 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (snapshot.task.status === 'running' && snapshot.output.totalBytes === 11 && output === 'task-output') break;
  assert.ok(Date.now() < deadline, 'Running native snapshot/output did not reach the observation boundary');
  await new Promise(resolve => setTimeout(resolve, 10));
}
assert.equal(providerExited, false);
process.send({ phase: 'running-cut', pid: process.pid, childPid: task.pid, taskId: task.taskId,
  starts, completions, providerExited });
