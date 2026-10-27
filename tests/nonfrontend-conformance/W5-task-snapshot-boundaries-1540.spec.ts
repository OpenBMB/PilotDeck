import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskSnapshotRecoveryError, JsonFileBackgroundTaskSnapshotStore,
  type PersistedBackgroundTask } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
function snapshot(taskId = 'original'): PersistedBackgroundTask {
  return { task: { taskId, type: 'local_bash', kind: 'bash', command: 'fixture', cwd: '/local', status: 'completed',
    completionStatusSentInAttachment: false, lastReportedTotalLines: 0, isBackgrounded: true, interrupted: false,
    startedAt: '2026-10-23T00:00:00.000Z', endedAt: '2026-10-23T00:00:01.000Z', outputBytes: 0, exitCode: 0 },
  output: { totalBytes: 0, persisted: false } };
}

test('W5 1540 task snapshot cold admission rejects invalid fields and duplicate identities without touching original evidence', async () => {
  const home = await mkdtemp(join(root!, 'task-invalid-fields-')), filePath = join(home, 'snapshot.json');
  const changes: Array<(value: Record<string, any>) => void> = [
    value => { value.task = null; }, value => { value.output = []; },
    value => { value.task.taskId = ''; }, value => { value.task.type = 'future'; },
    value => { value.task.kind = 'future'; }, value => { value.task.status = 'future'; },
    value => { value.task.command = ''; }, value => { value.task.cwd = ''; },
    value => { value.task.completionStatusSentInAttachment = 1; }, value => { value.task.lastReportedTotalLines = -1; },
    value => { value.task.isBackgrounded = 'true'; }, value => { value.task.interrupted = null; },
    value => { value.task.startedAt = 'invalid'; }, value => { value.task.endedAt = 'invalid'; },
    value => { value.task.agentId = 1; }, value => { value.task.sessionId = {}; },
    value => { value.task.pid = -1; }, value => { value.task.exitCode = 0.5; },
    value => { value.task.outputBytes = -1; }, value => { value.output.totalBytes = Number.MAX_SAFE_INTEGER + 1; },
    value => { value.output.persisted = 'false'; }, value => { value.output.totalBytes = 1; },
    value => { value.output.totalBytes = 1; value.task.outputBytes = 1; },
  ];
  for (const [index, change] of changes.entries()) {
    const value = structuredClone(snapshot()); change(value);
    const original = JSON.stringify({ version: 1, tasks: [value], retained: index });
    await writeFile(filePath, original); const before = await stat(filePath);
    assert.throws(() => new JsonFileBackgroundTaskSnapshotStore({ filePath }), error =>
      error instanceof BackgroundTaskSnapshotRecoveryError && /invalid task at index 0/.test(error.message));
    assert.equal(await readFile(filePath, 'utf8'), original); assert.equal((await stat(filePath)).mtimeMs, before.mtimeMs);
  }
  const duplicate = JSON.stringify({ version: 1, tasks: [snapshot(), snapshot()] }); await writeFile(filePath, duplicate);
  assert.throws(() => new JsonFileBackgroundTaskSnapshotStore({ filePath }), /repeats taskId/);
  assert.equal(await readFile(filePath, 'utf8'), duplicate);
  await writeFile(filePath, JSON.stringify({ version: 1, tasks: [snapshot()] }));
  const native = new JsonFileBackgroundTaskSnapshotStore({ filePath }); const before = await readFile(filePath, 'utf8');
  const invalid = snapshot('refused'); invalid.task.status = 'future' as never;
  assert.throws(() => native.write(invalid), TypeError);
  assert.deepEqual(native.load(), [snapshot()]); assert.equal(await readFile(filePath, 'utf8'), before);
  const loaded = native.load(); loaded[0].task.command = 'caller mutation';
  assert.equal(native.load()[0].task.command, 'fixture'); assert.deepEqual(await readdir(home), ['snapshot.json']);
});

test('W5 1540 task snapshot native rename refusal preserves disk evidence and serial successor recovers original store', async () => {
  for (const reason of [new Error('original rename refusal'), undefined]) {
    const home = await mkdtemp(join(root!, 'task-rename-refusal-')), filePath = join(home, 'snapshot.json');
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath }); await store.write(snapshot());
    const before = await readFile(filePath, 'utf8'), mtime = (await stat(filePath)).mtimeMs;
    const nativeRename = fs.promises.rename; let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; }); let renames = 0;
    fs.promises.rename = (async (from, to) => {
      if (String(to) === filePath && ++renames === 1) { enter(); await held; throw reason; }
      return nativeRename(from, to);
    }) as typeof fs.promises.rename; syncBuiltinESMExports();
    let writing: Promise<void> | undefined, later: Promise<void> | undefined;
    try {
      const update = snapshot(); update.task.command = 'refused update';
      writing = store.write(update); const observed = writing.then(() => ({ refused: false, reason: null as unknown }), error => ({ refused: true, reason: error }));
      update.task.command = 'caller changed after admission';
      await entered;
      assert.equal(await readFile(filePath, 'utf8'), before);
      assert.equal((await stat(filePath)).mtimeMs, mtime);
      assert.deepEqual(new JsonFileBackgroundTaskSnapshotStore({ filePath }).load(), [snapshot()]);
      assert.equal(store.load()[0].task.command, 'refused update');
      let laterSettled = false; later = store.write(snapshot('successor')).then(() => { laterSettled = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(laterSettled, false); assert.equal(renames, 1);
      release(); const refusal = await observed; assert.equal(refusal.refused, true); assert.equal(refusal.reason, reason);
      // The failed candidate remains a separate file; the destination was never replaced by that rename.
      assert.ok((await readdir(home)).some(name => name.endsWith('.tmp')));
      await later; await store.flush();
      const cold = new JsonFileBackgroundTaskSnapshotStore({ filePath });
      assert.deepEqual(cold.load().map(value => [value.task.taskId, value.task.command]), [['original', 'refused update'], ['successor', 'fixture']]);
      assert.equal(renames, 2);
      assert.equal(JSON.parse(before).tasks[0].task.command, 'fixture');
    } finally {
      release(); await Promise.allSettled([writing, later].filter((value): value is Promise<void> => !!value));
      fs.promises.rename = nativeRename; syncBuiltinESMExports();
    }
  }
});
