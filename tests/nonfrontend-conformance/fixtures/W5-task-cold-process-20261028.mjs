import assert from 'node:assert/strict';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BackgroundTaskRuntime } from '../../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../../src/task/storage/BackgroundTaskSnapshotStore.js';

const [home, taskId, expectedStatus, parentPid] = process.argv.slice(2);
assert.notEqual(process.pid, Number(parentPid));
assert.ok(['completed', 'unknown'].includes(expectedStatus));
const filePath = join(home, 'tasks.json');
const before = await readFile(filePath);
const beforeMtime = (await stat(filePath, { bigint: true })).mtimeNs;
const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
let starts = 0;
let completions = 0;
const runtime = new BackgroundTaskRuntime({ projectId: home, diskSpillDir: join(home, 'output'), snapshotStore: store,
  shell: { async start() { starts++; assert.fail('Cold recovery must not start a shell'); } },
  onCompletion() { completions++; } });
let restored;
let output;
try {
  restored = runtime.get(taskId);
  assert.ok(restored);
  assert.equal(restored.taskId, taskId);
  assert.equal(restored.sessionId, 'cold-session');
  assert.equal(restored.agentId, 'cold-agent');
  assert.equal(restored.status, expectedStatus);
  output = runtime.getOutput(taskId, 0, 100).content;
  assert.equal(output, 'task-output');
  assert.equal((await runtime.wait(taskId)).outcome, expectedStatus);
  if (expectedStatus === 'unknown') {
    assert.equal(restored.pid, undefined);
    assert.equal(restored.exitCode, undefined);
    await assert.rejects(runtime.stop(taskId), /unknown restored state/);
  }
} finally {
  await runtime.dispose();
}
assert.equal(starts, 0);
assert.equal(completions, 0);
const after = await readFile(filePath);
const afterMtime = (await stat(filePath, { bigint: true })).mtimeNs;
assert.equal(new JsonFileBackgroundTaskSnapshotStore({ filePath }).load()[0].task.status, expectedStatus);
if (expectedStatus === 'completed') {
  assert.ok(after.equals(before));
  assert.equal(afterMtime, beforeMtime);
} else {
  assert.equal(JSON.parse(before).tasks[0].task.status, 'running');
  assert.equal(JSON.parse(after).tasks[0].task.status, 'unknown');
}
await writeFile(join(home, 'cold-observation.json'), JSON.stringify({ pid: process.pid, parentPid: Number(parentPid),
  starts, completions, restored, beforeMtime: beforeMtime.toString(), afterMtime: afterMtime.toString(),
  snapshotBytesPreserved: after.equals(before), output }, null, 2) + '\n');
