import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {BackgroundTaskSnapshotRecoveryError, JsonFileBackgroundTaskSnapshotStore}
  from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

test('W5 native task version1 recovery validates complete metadata and output before exposing effects', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-native-matrix-'));
  const original = {task: {taskId: 'original-task', type: 'local_bash', kind: 'bash',
    command: 'must-never-run', cwd: root, sessionId: 'original-session', agentId: 'original-agent',
    status: 'completed', exitCode: 0, startedAt: '2026-10-28T00:00:00.000Z',
    endedAt: '2026-10-28T00:00:01.000Z', completionStatusSentInAttachment: true,
    lastReportedTotalLines: 3, isBackgrounded: true, interrupted: false, outputBytes: 8},
  output: {totalBytes: 8, persisted: true}};
  const mismatch = structuredClone(original); mismatch.task.outputBytes = 7;
  const cases = [
    {name: 'current-v1', value: {version: 1, tasks: [original]}, output: 'original', valid: true},
    {name: 'unversioned', value: {tasks: [original]}, output: 'original', error: /unsupported schema/},
    {name: 'version-zero', value: {version: 0, tasks: [original]}, output: 'original', error: /unsupported schema/},
    {name: 'future-version', value: {version: 999, tasks: [original]}, output: 'original', error: /unsupported schema/},
    {name: 'malformed-json', text: '{"version":1,"tasks":[', output: 'original', error: /not valid JSON/},
    {name: 'duplicate-identity', value: {version: 1, tasks: [original, original]}, output: 'original', error: /repeats taskId/},
    {name: 'byte-count-conflict', value: {version: 1, tasks: [mismatch]}, output: 'original', error: /invalid task/},
    {name: 'missing-output', value: {version: 1, tasks: [original]}, error: /Could not restore task output/},
    {name: 'short-output', value: {version: 1, tasks: [original]}, output: 'short', error: /bytes; expected 8/},
    {name: 'long-output', value: {version: 1, tasks: [original]}, output: 'original-long', error: /bytes; expected 8/},
  ];
  const observations = [];
  for (const entry of cases) {
    const home = join(root, entry.name), output = join(home, 'output'), filePath = join(home, 'tasks.json');
    await mkdir(output, {recursive: true});
    const text = entry.text ?? JSON.stringify(entry.value);
    await writeFile(filePath, text);
    const outputPath = join(output, 'original-task.log');
    if (entry.output !== undefined) await writeFile(outputPath, entry.output);
    const before = await readFile(filePath), beforeMtime = (await stat(filePath, {bigint: true})).mtimeNs;
    const beforeNames = await readdir(home), beforeOutputNames = await readdir(output);
    await writeFile(join(root, `${entry.name}-input.json`), JSON.stringify({name: entry.name,
      rawSnapshot: text, output: entry.output ?? null, expectedValid: Boolean(entry.valid)}, null, 2));
    let starts = 0, completions = 0, writes = 0, runtime;
    let failure;
    try {
      const store = new JsonFileBackgroundTaskSnapshotStore({filePath});
      const write = store.write.bind(store);
      store.write = async snapshot => { writes++; return write(snapshot); };
      runtime = new BackgroundTaskRuntime({projectId: home, snapshotStore: store, diskSpillDir: output,
        shell: {async start() { starts++; assert.fail('Restoration must not start a process'); }},
        onCompletion() { completions++; }});
      assert.equal(entry.valid, true, `${entry.name} unexpectedly recovered`);
      const restored = runtime.get('original-task');
      assert.equal(restored.status, 'completed');
      assert.equal(restored.sessionId, original.task.sessionId);
      assert.equal(restored.agentId, original.task.agentId);
      assert.equal(restored.lastReportedTotalLines, 3);
      assert.equal(restored.outputBytes, 8);
      assert.deepEqual(runtime.getOutput('original-task', 3, 3),
        {content: 'gin', nextOffset: 6, totalBytes: 8, truncated: false});
      assert.equal((await runtime.wait('original-task')).outcome, 'completed');
      const loaded = store.load(); loaded[0].task.command = 'caller mutation';
      assert.equal(store.load()[0].task.command, original.task.command);
    } catch (error) {
      if (entry.valid) throw error;
      assert.match(error.message, entry.error);
      if (!['missing-output', 'short-output', 'long-output'].includes(entry.name)) {
        assert.ok(error instanceof BackgroundTaskSnapshotRecoveryError);
      }
      failure = {name: error.name, message: error.message};
    } finally { await runtime?.dispose(); }
    assert.deepEqual({starts, completions, writes}, {starts: 0, completions: 0, writes: 0});
    assert.ok((await readFile(filePath)).equals(before));
    assert.equal((await stat(filePath, {bigint: true})).mtimeNs, beforeMtime);
    assert.deepEqual(await readdir(home), beforeNames);
    assert.deepEqual(await readdir(output), beforeOutputNames);
    if (entry.output !== undefined) assert.equal(await readFile(outputPath, 'utf8'), entry.output);
    const observation = {name: entry.name, filePath, outputPath, input: join(root, `${entry.name}-input.json`),
      valid: Boolean(entry.valid), failure: failure ?? null, starts, completions, writes,
      bytesPreserved: true, mtimePreserved: true, directoryNamesPreserved: true,
      readAndDigestWatermarkClaim: false, successfulMigrationClaim: false};
    observations.push(observation);
    await writeFile(join(root, 'observations.json'), JSON.stringify(observations, null, 2));
  }
  assert.equal(observations.length, 10);
});
