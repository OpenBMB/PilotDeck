import assert from 'node:assert/strict';
import {readFile, stat, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import {createNodeDetachedShellPort} from '../../src/tool/execution-world/DetachedShellPort.js';

const [stateDir, taskId, sessionId, resultPath] = process.argv.slice(2);
const filePath = join(stateDir, 'state.json');
const before = await readFile(filePath);
const beforeMtime = (await stat(filePath, {bigint: true})).mtimeNs;
const store = new JsonFileBackgroundTaskSnapshotStore({filePath});
let starts = 0, completions = 0, writes = 0;
const write = store.write.bind(store);
store.write = async snapshot => { writes++; return write(snapshot); };
const native = createNodeDetachedShellPort();
const runtime = new BackgroundTaskRuntime({snapshotStore: store, diskSpillDir: join(stateDir, 'output'),
  shell: {async start(request) { starts++; return native.start(request); }},
  onCompletion() { completions++; }});
const task = runtime.get(taskId);
assert.equal(task.taskId, taskId);
assert.equal(task.status, 'cancelled');
assert.equal(task.sessionId, sessionId);
assert.equal(task.agentId, 'world-agent');
assert.equal((await runtime.wait(taskId)).outcome, 'completed');
await runtime.stop(taskId);
await runtime.dispose();
assert.deepEqual([starts, completions, writes], [0, 0, 0]);
const after = await readFile(filePath);
const afterMtime = (await stat(filePath, {bigint: true})).mtimeNs;
assert.ok(after.equals(before));
assert.equal(afterMtime, beforeMtime);
await writeFile(resultPath, JSON.stringify({pid: process.pid, task, starts, completions, writes,
  bytesPreserved: after.equals(before), mtimePreserved: afterMtime === beforeMtime}) + '\n');
