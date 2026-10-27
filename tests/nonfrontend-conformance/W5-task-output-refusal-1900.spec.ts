import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1900 native task actual spill directory refusal preserves live completion but cold restore refuses missing original bytes', async () => {
  const home: string = await mkdtemp(join(root!, 'task-spill-refusal-'));
  const filePath = join(home, 'state.json'), output = join(home, 'blocked-output');
  await writeFile(output, 'Original output-directory obstruction');
  const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
  let finish!: (value: { exitCode: number; exitSignal: null }) => void, starts = 0;
  const exit = new Promise<{ exitCode: number; exitSignal: null }>(resolve => { finish = resolve; });
  const diagnostics: unknown[] = [], completions: Array<{ taskId: string; outputPreview: string; totalBytes: number }> = [];
  const runtime: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store, diskSpillDir: output,
    shell: { async start(spec) { starts++; assert.ok(spec.onStdout); spec.onStdout('original'); return { exit, terminate() { assert.fail('Already settled child'); } }; } },
    onDiagnostic(error) { diagnostics.push(error); }, onCompletion(event) { completions.push(event); } });
  try {
    const task = await runtime.start({ command: 'injected-only', cwd: home, sessionId: 'original-session' });
    assert.equal(runtime.getOutput(task.taskId, 0).content, 'original');
    finish({ exitCode: 0, exitSignal: null }); assert.equal((await runtime.wait(task.taskId))?.task.status, 'completed');
    assert.deepEqual(diagnostics, []); assert.equal(completions.length, 1);
    assert.equal(completions[0]?.taskId, task.taskId); assert.equal(completions[0]?.outputPreview, 'original');
    assert.equal(completions[0]?.totalBytes, 8); await store.flush();
    const before = await readFile(filePath), mtime = (await stat(filePath)).mtimeMs;
    const persisted = JSON.parse(before.toString()).tasks[0]; assert.equal(persisted.task.status, 'completed');
    assert.deepEqual(persisted.output, { totalBytes: 8, persisted: true });
    await runtime.dispose(); assert.ok((await readFile(filePath)).equals(before)); assert.equal((await stat(filePath)).mtimeMs, mtime);
    assert.throws(() => new BackgroundTaskRuntime({ projectId: home, diskSpillDir: output,
      snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath }),
      shell: { async start(): Promise<never> { starts++; throw Error('No cold replay'); } } }), /Could not restore task output/);
    assert.equal(starts, 1); assert.equal(completions.length, 1);
    assert.ok((await readFile(filePath)).equals(before)); assert.equal((await stat(filePath)).mtimeMs, mtime);
    assert.equal(await readFile(output, 'utf8'), 'Original output-directory obstruction');
  } finally { finish({ exitCode: 0, exitSignal: null }); await runtime.dispose(); }
});
