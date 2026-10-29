import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

test('W5 refused native terminal publication cannot claim completion notification dispatch', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-completion-publication-'));
  const observations = [];
  for (const refuse of [true, false]) {
    const home = path.join(root, refuse ? 'refused' : 'success'); fs.mkdirSync(home);
    const filePath = path.join(home, 'state.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({filePath});
    let finish; const exit = new Promise(resolve => {finish = resolve;});
    const completions = [], subscribed = [], diagnostics = [];
    let starts = 0, runtime, disposal, backup;
    try {
      runtime = new BackgroundTaskRuntime({projectId: home, snapshotStore: store, diskSpillDir: path.join(home, 'output'),
        shell: {async start() {starts++; return {exit, terminate() {assert.fail('Original child already settled');}};}},
        onCompletion(event) {completions.push(event);}, onDiagnostic(error) {diagnostics.push({code: error.code, message: error.message});}});
      runtime.subscribeCompletionEvents(event => subscribed.push(event));
      const task = await runtime.start({command: 'controlled-exit', cwd: home, sessionId: 'original-session'});
      const before = {bytes: fs.readFileSync(filePath).toString('base64'), mtimeNs: String(fs.statSync(filePath, {bigint: true}).mtimeNs)};
      if (refuse) {
        backup = filePath + '.original'; fs.renameSync(filePath, backup); fs.mkdirSync(filePath);
      }
      finish({exitCode: 0, exitSignal: null});
      const waited = await runtime.wait(task.taskId);
      const live = runtime.get(task.taskId), admitted = store.load();
      if (refuse) {fs.rmdirSync(filePath); fs.renameSync(backup, filePath); backup = undefined;}
      const published = store.readPublished();
      const after = {bytes: fs.readFileSync(filePath).toString('base64'), mtimeNs: String(fs.statSync(filePath, {bigint: true}).mtimeNs)};
      const disposed = await runtime.dispose().then(() => ({rejected: false}), error => ({rejected: true, code: error.code}));
      disposal = true;
      observations.push({refuse, taskId: task.taskId, live, admitted, published, waited,
        completions, subscribed, diagnostics, starts, before, after, disposed});
      fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      assert.equal(live.status, 'completed'); assert.equal(waited.outcome, 'completed'); assert.equal(starts, 1);
      assert.equal(completions.length, refuse ? 0 : 1); assert.equal(subscribed.length, refuse ? 0 : 1);
      assert.equal(live.completionStatusSentInAttachment, !refuse, 'No dispatch acknowledgment after native terminal publication refusal');
      assert.equal(diagnostics.length, refuse ? 1 : 0);
      if (refuse) {
        assert.deepEqual(before, after); assert.equal(published.tasks[0].task.status, 'running');
        assert.equal(published.tasks[0].task.completionStatusSentInAttachment, false);
        assert.equal(admitted[0].task.status, 'completed'); assert.equal(disposed.rejected, true);
      } else {
        assert.equal(published.tasks[0].task.status, 'completed');
        assert.equal(published.tasks[0].task.completionStatusSentInAttachment, true); assert.equal(disposed.rejected, false);
      }
    } finally {
      finish({exitCode: 0, exitSignal: null});
      if (backup) {fs.rmdirSync(filePath); fs.renameSync(backup, filePath);}
      if (!disposal) await runtime?.dispose().catch(() => undefined);
    }
  }
});

test('W5 best effort spill refusal permits live completion but cold output recovery remains unavailable', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-spill-completion-'));
  const spill = path.join(root, 'output'), filePath = path.join(root, 'state.json');
  fs.writeFileSync(spill, 'native obstruction');
  const store = new JsonFileBackgroundTaskSnapshotStore({filePath});
  let emit, finish; const exit = new Promise(resolve => {finish = resolve;});
  const completions = [], diagnostics = []; let starts = 0, restoredStarts = 0;
  const runtime = new BackgroundTaskRuntime({projectId: root, snapshotStore: store, diskSpillDir: spill,
    shell: {async start(request) {starts++; emit = request.onStdout; return {exit, terminate() {assert.fail('Settled child');}};}},
    onCompletion(event) {completions.push(event);}, onDiagnostic(error) {diagnostics.push(String(error));}});
  try {
    const task = await runtime.start({command: 'controlled-output', cwd: root, sessionId: 'original-session'});
    emit(Buffer.from('original-output')); finish({exitCode: 0, exitSignal: null});
    await runtime.wait(task.taskId);
    const output = runtime.getOutput(task.taskId, 0, 100), published = store.readPublished();
    assert.equal(output.content, 'original-output'); assert.equal(output.truncated, false);
    assert.equal(completions.length, 1); assert.equal(completions[0].outputPreview, 'original-output');
    assert.equal(published.tasks[0].task.status, 'completed'); assert.equal(published.tasks[0].output.persisted, true);
    assert.equal(diagnostics.length, 0); assert.equal(starts, 1);
    await runtime.dispose();
    let recoveryFailure;
    assert.throws(() => new BackgroundTaskRuntime({snapshotStore: new JsonFileBackgroundTaskSnapshotStore({filePath}), diskSpillDir: spill,
      shell: {async start() {restoredStarts++; assert.fail('No process replay');}}}), error => {
      recoveryFailure = error.message; return /does not confirm the complete spill prefix/.test(error.message);
    });
    assert.equal(restoredStarts, 0);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({taskId: task.taskId, output, published, completions,
      diagnostics, starts, restoredStarts, recoveryFailure,
      boundary: 'Declared best-effort spill and live notification policy. persisted means configured storage; published metadata alone is not validated durable output or a process receipt.'}, null, 2));
  } finally {finish({exitCode: 0, exitSignal: null}); await runtime.dispose();}
});
