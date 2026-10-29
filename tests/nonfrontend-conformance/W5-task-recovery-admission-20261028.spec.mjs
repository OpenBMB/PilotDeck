import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

function snapshot(taskId, status, cwd) {
  return {task: {taskId, type: 'local_bash', kind: 'bash', command: 'never-replay', cwd,
    sessionId: 'original-session', agentId: 'original-agent', status, pid: 12345,
    startedAt: '2026-10-28T00:00:00.000Z', completionStatusSentInAttachment: false,
    lastReportedTotalLines: 2, isBackgrounded: true, interrupted: false, outputBytes: 4},
  output: {totalBytes: 4, confirmedBytes: 4, persisted: true}};
}

for (const status of ['pending', 'running']) {
  for (const invalid of ['missing', 'short', 'deficit']) {
    test(`W5 native task recovery refuses later ${invalid} output before reconciling earlier ${status}`, async () => {
      const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-recovery-admission-'));
      const output = path.join(root, 'output'), filePath = path.join(root, 'tasks.json');
      fs.mkdirSync(output);
      const first = snapshot('first', status, root), second = snapshot('second', 'completed', root);
      if (invalid === 'deficit') second.output.confirmedBytes = 2;
      fs.writeFileSync(filePath, JSON.stringify({version: 1, snapshotId: 'original-publication', tasks: [first, second]}));
      fs.writeFileSync(path.join(output, 'first.log'), 'good');
      if (invalid !== 'missing') fs.writeFileSync(path.join(output, 'second.log'), invalid === 'short' ? 'bad' : 'last');
      const before = fs.readFileSync(filePath), beforeMtime = fs.statSync(filePath, {bigint: true}).mtimeNs;
      const store = new JsonFileBackgroundTaskSnapshotStore({filePath}), writes = [];
      const nativeWrite = store.write.bind(store);
      store.write = async value => { writes.push(structuredClone(value)); await nativeWrite(value); };
      let starts = 0, completions = 0, failure;
      try {
        new BackgroundTaskRuntime({snapshotStore: store, diskSpillDir: output,
          shell: {async start() { starts++; assert.fail('Recovery must not spawn'); }},
          onCompletion() { completions++; }});
      } catch (error) { failure = error; }
      await store.flush();
      const after = fs.readFileSync(filePath), afterMtime = fs.statSync(filePath, {bigint: true}).mtimeNs;
      const observed = {status, invalid, error: failure?.message, starts, completions, writes,
        admittedStatuses: store.load().map(value => value.task.status),
        publishedStatuses: store.readPublished().tasks.map(value => value.task.status),
        bytesPreserved: after.equals(before), mtimePreserved: afterMtime === beforeMtime,
        firstOutputPreserved: fs.readFileSync(path.join(output, 'first.log'), 'utf8') === 'good'};
      fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observed, null, 2));
      assert.ok(failure, 'Invalid later output must refuse runtime construction');
      assert.match(failure.message, invalid === 'missing' ? /Could not restore task output/ :
        invalid === 'short' ? /has 3 bytes; expected 4/ : /does not confirm the complete spill prefix/);
      assert.equal(starts, 0); assert.equal(completions, 0);
      assert.equal(writes.length, 0, 'Refused recovery must not reconcile an earlier record');
      assert.deepEqual(observed.admittedStatuses, [status, 'completed']);
      assert.deepEqual(observed.publishedStatuses, [status, 'completed']);
      assert.equal(observed.bytesPreserved, true);
      assert.equal(observed.mtimePreserved, true);
      assert.equal(observed.firstOutputPreserved, true);
    });
  }
}

test('W5 native task recovery reconciles every valid unsettled record after complete output admission', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-recovery-admitted-'));
  const output = path.join(root, 'output'), filePath = path.join(root, 'tasks.json');
  fs.mkdirSync(output);
  const originals = ['pending', 'running', 'completed'].map((status, index) => snapshot(`task-${index}`, status, root));
  for (const value of originals) fs.writeFileSync(path.join(output, `${value.task.taskId}.log`), 'good');
  fs.writeFileSync(filePath, JSON.stringify({version: 1, tasks: originals}));
  const store = new JsonFileBackgroundTaskSnapshotStore({filePath}), writes = [];
  const nativeWrite = store.write.bind(store);
  store.write = async value => { writes.push(structuredClone(value)); await nativeWrite(value); };
  let starts = 0, completions = 0;
  const runtime = new BackgroundTaskRuntime({snapshotStore: store, diskSpillDir: output,
    shell: {async start() { starts++; assert.fail('Recovery must not spawn'); }},
    onCompletion() { completions++; }});
  try {
    await store.flush();
    assert.deepEqual(runtime.list().map(task => task.status), ['unknown', 'unknown', 'completed']);
    assert.deepEqual(writes.map(value => value.task.taskId), ['task-0', 'task-1']);
    for (const value of writes) {
      assert.equal(value.task.status, 'unknown'); assert.equal(value.task.pid, undefined);
      assert.equal(value.task.sessionId, 'original-session'); assert.equal(value.task.agentId, 'original-agent');
      assert.equal(value.task.lastReportedTotalLines, 2); assert.equal(value.output.confirmedBytes, 4);
    }
    assert.deepEqual(store.readPublished().tasks.map(value => value.task.status), ['unknown', 'unknown', 'completed']);
    for (const value of originals) assert.equal(runtime.getOutput(value.task.taskId, 0).content, 'good');
    assert.deepEqual([starts, completions], [0, 0]);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({writes,
      statuses: runtime.list().map(task => task.status), starts, completions}, null, 2));
  } finally { await runtime.dispose(); }
});
