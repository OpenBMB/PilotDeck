import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import {TaskOutputStore} from '../../src/task/storage/TaskOutputStore.js';

test('W5 native metadata distinguishes complete and refused spill prefixes without changing live completion policy', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-output-confirmation-'));
  const observations = [];
  for (const refused of [false, true]) {
    const home = path.join(root, refused ? 'refused' : 'complete'); fs.mkdirSync(home);
    const filePath = path.join(home, 'state.json'), spill = path.join(home, 'output');
    if (refused) fs.writeFileSync(spill, 'native obstruction');
    const store = new JsonFileBackgroundTaskSnapshotStore({filePath});
    let emit, finish; const exit = new Promise(resolve => {finish = resolve;});
    let starts = 0, coldStarts = 0, coldCompletions = 0; const completions = [];
    const runtime = new BackgroundTaskRuntime({snapshotStore: store, diskSpillDir: spill,
      shell: {async start(request) {starts++; emit = request.onStdout; return {exit, terminate() {assert.fail('Settled provider');}};}},
      onCompletion(event) {completions.push(event);}});
    let cold;
    try {
      const task = await runtime.start({command: 'controlled-output', cwd: home, sessionId: 'original-session'});
      emit(Buffer.from('original-output')); finish({exitCode: 0, exitSignal: null});
      await runtime.wait(task.taskId);
      assert.equal(completions.length, 1); assert.equal(completions[0].outputPreview, 'original-output');
      assert.equal(runtime.getOutput(task.taskId, 0).content, 'original-output');
      const published = store.readPublished(), snapshot = published.tasks[0];
      assert.equal(snapshot.output.totalBytes, 15); assert.equal(snapshot.output.persisted, true);
      assert.equal(snapshot.output.confirmedBytes, refused ? 0 : 15);
      assert.equal(snapshot.task.status, 'completed');
      await runtime.dispose();
      const before = fs.readFileSync(filePath), mtime = fs.statSync(filePath, {bigint: true}).mtimeNs;
      const options = {snapshotStore: new JsonFileBackgroundTaskSnapshotStore({filePath}), diskSpillDir: spill,
        shell: {async start() {coldStarts++; assert.fail('No process replay');}}, onCompletion() {coldCompletions++;}};
      let failure;
      if (refused) {
        assert.throws(() => new BackgroundTaskRuntime(options), error => {
          failure = error.message; return /does not confirm the complete spill prefix/.test(error.message);
        });
      } else {
        cold = new BackgroundTaskRuntime(options);
        assert.equal(cold.getOutput(task.taskId, 0).content, 'original-output');
        assert.equal(cold.get(task.taskId).status, 'completed'); await cold.dispose();
      }
      assert.deepEqual(fs.readFileSync(filePath), before); assert.equal(fs.statSync(filePath, {bigint: true}).mtimeNs, mtime);
      assert.deepEqual({starts, coldStarts, coldCompletions}, {starts: 1, coldStarts: 0, coldCompletions: 0});
      observations.push({refused, taskId: task.taskId, published, completions, starts, coldStarts, coldCompletions,
        failure: failure ?? null, metadataBytesAndMtimePreserved: true});
      fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
    } finally {finish({exitCode: 0, exitSignal: null}); await runtime.dispose(); await cold?.dispose();}
  }
});

test('W5 native spill confirmation seals gaps and rejects incomplete or invalid recovery metadata', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-confirmation-gap-'));
  const log = path.join(root, 'original.log');
  const output = new TaskOutputStore({taskId: 'original', diskSpillDir: root, maxMemoryBytes: 4});
  const observations = {invalidMetadata: [], invalidRestore: []};
  try {
    output.append('AAAA'); await output.flush(); assert.equal(output.confirmedBytes(), 4);
    fs.renameSync(log, log + '.saved'); fs.mkdirSync(log);
    output.append('BBBB'); await output.flush(); assert.equal(output.confirmedBytes(), 4);
    fs.rmdirSync(log); fs.renameSync(log + '.saved', log);
    output.append('CCCC'); await output.flush(); assert.equal(output.confirmedBytes(), 4);
    const slice = output.readSlice(0, 100); assert.deepEqual(slice, {content: 'AAAACCCC', nextOffset: 12, totalBytes: 12, truncated: true});
    assert.equal(fs.readFileSync(log, 'utf8'), 'AAAACCCC');
    // Even a matching physical length cannot override an explicit known deficit.
    fs.appendFileSync(log, 'XXXX'); assert.equal(fs.statSync(log).size, 12);
    assert.throws(() => new TaskOutputStore({taskId: 'original', diskSpillDir: root,
      restore: {expectedTotalBytes: 12, confirmedBytes: 4}}), /does not confirm the complete spill prefix/);
    for (const confirmedBytes of [-1, 1.5, 13, null]) {
      assert.throws(() => new TaskOutputStore({taskId: 'original', diskSpillDir: root,
        restore: {expectedTotalBytes: 12, confirmedBytes}}), /does not confirm/);
      observations.invalidRestore.push(confirmedBytes);
    }
    const metadata = {task: {taskId: 'original', type: 'local_bash', kind: 'bash', command: 'never-run', cwd: root,
      status: 'completed', startedAt: '2026-10-28T00:00:00.000Z', endedAt: '2026-10-28T00:00:01.000Z',
      completionStatusSentInAttachment: false, lastReportedTotalLines: 0, isBackgrounded: true,
      interrupted: false, outputBytes: 12}, output: {totalBytes: 12, persisted: true}};
    const filePath = path.join(root, 'state.json'), store = new JsonFileBackgroundTaskSnapshotStore({filePath});
    await store.write(metadata);
    const before = fs.readFileSync(filePath);
    for (const confirmedBytes of [-1, 1.5, 13, null]) {
      const value = structuredClone(metadata); value.output.confirmedBytes = confirmedBytes;
      assert.throws(() => store.write(value), /confirmedBytes/);
      assert.deepEqual(fs.readFileSync(filePath), before);
      const invalidPath = path.join(root, 'invalid.json');
      fs.writeFileSync(invalidPath, JSON.stringify({version: 1, tasks: [value]}));
      assert.throws(() => new JsonFileBackgroundTaskSnapshotStore({filePath: invalidPath}), /invalid task/);
      observations.invalidMetadata.push(confirmedBytes);
    }
    const valid = structuredClone(metadata); valid.output.confirmedBytes = 4;
    await store.write(valid); assert.equal(store.readPublished().tasks[0].output.confirmedBytes, 4);
    Object.assign(observations, {continuousPrefix: output.confirmedBytes(), totalBytes: output.totalBytes(), slice,
      knownDeficitRejectsMatchingLength: true, boundary: 'Confirmed prefix reports successful append calls only, not fsync/content verification/joint transaction or independent writer coverage.'});
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
  } finally {await output.close();}
});
