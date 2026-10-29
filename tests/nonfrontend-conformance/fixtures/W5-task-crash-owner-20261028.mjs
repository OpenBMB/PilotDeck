import assert from 'node:assert/strict';
import { join } from 'node:path';
import { BackgroundTaskRuntime } from '../../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createNodeDetachedShellPort } from '../../../src/tool/execution-world/DetachedShellPort.js';

const [home, cut] = process.argv.slice(2);
assert.ok(['before-write', 'after-write'].includes(cut));
const store = new JsonFileBackgroundTaskSnapshotStore({ filePath: join(home, 'tasks.json') });
const nativeWrite = store.write.bind(store);
const shell = createNodeDetachedShellPort();
let starts = 0;
let completions = 0;
let terminalWrites = 0;
let providerExited = false;
const keepAlive = setInterval(() => undefined, 1000);
store.write = async snapshot => {
  if (snapshot.task.status !== 'completed') return nativeWrite(snapshot);
  terminalWrites++;
  assert.equal(providerExited, true);
  if (cut === 'after-write') await nativeWrite(snapshot);
  process.send({ phase: 'terminal-cut', pid: process.pid, taskId: snapshot.task.taskId,
    starts, completions, terminalWrites, providerExited, cut });
  await new Promise(() => undefined);
};
const runtime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store,
  diskSpillDir: join(home, 'output'), shell: { async start(input) {
    starts++;
    const child = await shell.start(input);
    void child.exit.then(() => { providerExited = true; });
    return child;
  } }, onCompletion() { completions++; } });
try {
  await runtime.start({ command: 'printf task-output; sleep 0.1', cwd: home,
    sessionId: 'cold-session', agentId: 'cold-agent' });
} catch (error) {
  clearInterval(keepAlive);
  throw error;
}
