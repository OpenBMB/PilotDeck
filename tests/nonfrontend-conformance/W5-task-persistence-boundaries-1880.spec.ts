import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore, type PersistedBackgroundTask } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1880 native task settlement write refusal suppresses completion while cold original receipt remains unknown', async () => {
  for (const reason of [new Error('original settlement write refusal'), undefined]) {
    const home: string = await mkdtemp(join(root!, 'task-settlement-refusal-'));
    const filePath = join(home, 'state.json'), output = join(home, 'output');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath }), originalWrite = store.write.bind(store);
    const diagnostics: unknown[] = []; let completions = 0, starts = 0, writes = 0;
    let finish!: (value: { exitCode: number; exitSignal: null }) => void;
    const exit = new Promise<{ exitCode: number; exitSignal: null }>(resolve => { finish = resolve; });
    store.write = async snapshot => { writes++; if (snapshot.task.status === 'completed') throw reason; await originalWrite(snapshot); };
    const runtime: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store, diskSpillDir: output,
      shell: { async start() { starts++; return { exit, terminate() { assert.fail('Already settled child'); } }; } },
      onDiagnostic(error) { diagnostics.push(error); }, onCompletion() { completions++; } });
    try {
      const task = await runtime.start({ command: 'injected-only', cwd: home, sessionId: 'original-session' });
      const before = await readFile(filePath), mtime = (await stat(filePath)).mtimeMs;
      finish({ exitCode: 0, exitSignal: null }); const waited = await runtime.wait(task.taskId);
      assert.equal(waited?.outcome, 'completed'); assert.equal(waited?.task.status, 'completed');
      assert.deepEqual(diagnostics, [reason]); assert.equal(completions, 0); assert.equal(writes, 3);
      await runtime.dispose(); assert.equal(starts, 1); assert.equal(writes, 3); assert.equal(completions, 0);
      assert.ok((await readFile(filePath)).equals(before)); assert.equal((await stat(filePath)).mtimeMs, mtime);
      assert.equal(JSON.parse(before.toString()).tasks[0].task.status, 'running');
      const coldPath = join(home, 'cold-copy.json'); await copyFile(filePath, coldPath);
      const coldStore = new JsonFileBackgroundTaskSnapshotStore({ filePath: coldPath });
      const cold: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: coldStore, diskSpillDir: output,
        shell: { async start(): Promise<never> { starts++; throw Error('No cold replay'); } }, onCompletion() { completions++; } });
      try {
        assert.equal(cold.get(task.taskId)?.status, 'unknown'); assert.equal((await cold.wait(task.taskId))?.outcome, 'unknown');
        await coldStore.flush(); assert.equal(coldStore.load()[0]?.task.status, 'unknown');
      } finally { await cold.dispose(); }
      assert.equal(starts, 1); assert.equal(completions, 0);
      assert.ok((await readFile(filePath)).equals(before)); assert.equal((await stat(filePath)).mtimeMs, mtime);
    } finally { finish({ exitCode: 0, exitSignal: null }); await runtime.dispose(); }
  }
});

test('W5 1880 native task cold output restore refuses missing short and long spill without replay or snapshot rewrite', async () => {
  const home: string = await mkdtemp(join(root!, 'task-output-restore-'));
  const filePath = join(home, 'original.json'), output = join(home, 'original-output'); await mkdir(output);
  const snapshot: PersistedBackgroundTask = { task: { taskId: 'original-task', type: 'local_bash', sessionId: 'original-session',
    kind: 'bash', command: 'injected-only', cwd: home, status: 'completed', completionStatusSentInAttachment: true,
    lastReportedTotalLines: 0, isBackgrounded: true, interrupted: false, startedAt: '2026-10-23T00:00:00.000Z',
    endedAt: '2026-10-23T00:00:01.000Z', exitCode: 0, outputBytes: 8 }, output: { totalBytes: 8, persisted: true } };
  const store = new JsonFileBackgroundTaskSnapshotStore({ filePath }); await store.write(snapshot); await store.flush();
  await writeFile(join(output, 'original-task.log'), 'original');
  const original = await readFile(filePath), mtime = (await stat(filePath)).mtimeMs;
  let starts = 0, completions = 0;
  for (const content of [undefined, 'short', 'original-long']) {
    const variant = await mkdtemp(join(home, 'variant-')), copy = join(variant, 'state.json'), spill = join(variant, 'output');
    await copyFile(filePath, copy); await mkdir(spill);
    if (content !== undefined) await writeFile(join(spill, 'original-task.log'), content);
    const before = await readFile(copy), beforeMtime = (await stat(copy)).mtimeMs;
    assert.throws(() => new BackgroundTaskRuntime({ projectId: home,
      snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath: copy }), diskSpillDir: spill,
      shell: { async start(): Promise<never> { starts++; throw Error('No recovery replay'); } }, onCompletion() { completions++; } }),
    content === undefined ? /Could not restore task output/ : /bytes; expected 8/);
    assert.ok((await readFile(copy)).equals(before)); assert.equal((await stat(copy)).mtimeMs, beforeMtime);
    if (content !== undefined) assert.equal(await readFile(join(spill, 'original-task.log'), 'utf8'), content);
  }
  const valid: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store, diskSpillDir: output,
    shell: { async start(): Promise<never> { starts++; throw Error('No valid replay'); } }, onCompletion() { completions++; } });
  try { assert.equal(valid.getOutput('original-task', 0).content, 'original'); assert.equal(valid.get('original-task')?.status, 'completed'); }
  finally { await valid.dispose(); }
  assert.equal(starts, 0); assert.equal(completions, 0); assert.ok((await readFile(filePath)).equals(original));
  assert.equal((await stat(filePath)).mtimeMs, mtime); assert.equal(await readFile(join(output, 'original-task.log'), 'utf8'), 'original');
});
