import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const load = file => import(pathToFileURL(join(process.env.W4_CANDIDATE_ROOT, 'src', file)));
const { FileHistoryStore } = await load('session/filesystem/FileHistoryStore.js');
const { JsonlTranscriptWriter } = await load('session/transcript/JsonlTranscriptWriter.js');
const { readTranscript } = await load('session/transcript/TranscriptReader.js');

function snapshotEntries(loaded) {
  return loaded.entries.filter(entry => entry.type === 'file_snapshot_recorded');
}

for (const [label, refusal] of [['Error', new Error('Original post-commit ACK loss')], ['undefined', undefined]]) {
  test(`W4 file history committed snapshot ACK ${label} loss fences queued mutations and replays original history`, async () => {
    const root = await mkdtemp(join(process.env.W4_ARTIFACT_ROOT, 'file-ack-'));
    const file = join(root, 'note.txt'), backupDir = join(root, 'backups');
    const transcriptPath = join(root, 'session.jsonl');
    const writer = new JsonlTranscriptWriter({ path: transcriptPath });
    let calls = 0, release, entered;
    const held = new Promise(resolve => { release = resolve; });
    const committed = new Promise(resolve => { entered = resolve; });
    const history = new FileHistoryStore({ backupDir, onSnapshotRecorded: async snapshot => {
      calls++;
      await writer.recordFileSnapshot('session', 'turn', {
        messageId: snapshot.messageId, trackedFileBackups: snapshot.trackedFileBackups,
        expectedFileStates: snapshot.expectedFileStates, snapshotTimestamp: snapshot.timestamp,
      });
      if (calls === 2) { entered(); await held; throw refusal; }
    } });
    await writeFile(file, 'before\n');
    await history.trackEdit(file, 'turn');
    await writeFile(file, 'accepted edit\n');
    const original = history.markEditCommitted(file, 'turn');
    const originalResult = Promise.allSettled([original]);
    await committed;
    const queuedResult = Promise.allSettled([history.makeSnapshot('later')]);
    release();
    const [first] = await originalResult, [queued] = await queuedResult;
    assert.equal(first.status, 'rejected');
    assert.equal(first.reason, refusal);
    assert.equal(queued.status, 'rejected');
    assert.equal(queued.reason.code, 'file_history_persistence_unresolved');
    assert.equal(calls, 2);
    assert.throws(() => history.getState(), error => error.code === 'file_history_persistence_unresolved');
    await assert.rejects(history.rewind('turn'), error => error.code === 'file_history_persistence_unresolved');
    await writer.close();
    const bytes = await readFile(transcriptPath);
    const backups = await readdir(backupDir);
    assert.equal(await readFile(file, 'utf8'), 'accepted edit\n');
    const loaded = await readTranscript(transcriptPath);
    assert.equal(loaded.diagnostics.filter(item => item.severity === 'error').length, 0);
    const entries = snapshotEntries(loaded);
    assert.equal(entries.length, 2);
    const fresh = new FileHistoryStore({ backupDir });
    fresh.replayFromTranscript(entries);
    assert.deepEqual(await fresh.getConflictPaths('turn'), []);
    const restored = await fresh.rewind('turn');
    assert.deepEqual(restored, { filesChanged: [file], missing: [], conflicts: [] });
    assert.equal(await readFile(file, 'utf8'), 'before\n');
    assert.ok((await readFile(transcriptPath)).equals(bytes));
    assert.deepEqual(await readdir(backupDir), backups);
    assert.equal(calls, 2);
  });
}

test('W4 file history cold multi-file conflict prevents restore and missing backup stays explicit after conflict resolution', async () => {
  const root = await mkdtemp(join(process.env.W4_ARTIFACT_ROOT, 'file-mixed-'));
  const backupDir = join(root, 'backups'), transcriptPath = join(root, 'session.jsonl');
  const writer = new JsonlTranscriptWriter({ path: transcriptPath });
  const files = [join(root, 'first.txt'), join(root, 'second.txt')];
  const history = new FileHistoryStore({ backupDir, onSnapshotRecorded: snapshot => writer.recordFileSnapshot('session', 'turn', {
    messageId: snapshot.messageId, trackedFileBackups: snapshot.trackedFileBackups,
    expectedFileStates: snapshot.expectedFileStates, snapshotTimestamp: snapshot.timestamp,
  }) });
  for (const file of files) {
    await writeFile(file, 'original\n');
    await history.trackEdit(file, 'turn');
    await writeFile(file, 'accepted edit\n');
    await history.markEditCommitted(file, 'turn');
  }
  const backup = history.getState().snapshots[0].trackedFileBackups[files[0]].backupFileName;
  await writer.close();
  await rm(join(backupDir, backup));
  await writeFile(files[1], 'external edit\n');
  const bytes = await readFile(transcriptPath);
  const fresh = new FileHistoryStore({ backupDir });
  fresh.replayFromTranscript(snapshotEntries(await readTranscript(transcriptPath)));
  assert.deepEqual(await fresh.rewind('turn'), { filesChanged: [], missing: [], conflicts: [files[1]] });
  assert.equal(await readFile(files[0], 'utf8'), 'accepted edit\n');
  assert.equal(await readFile(files[1], 'utf8'), 'external edit\n');
  await writeFile(files[1], 'accepted edit\n');
  assert.deepEqual(await fresh.rewind('turn'), { filesChanged: [files[1]], missing: [files[0]], conflicts: [] });
  assert.equal(await readFile(files[0], 'utf8'), 'accepted edit\n');
  assert.equal(await readFile(files[1], 'utf8'), 'original\n');
  assert.ok((await readFile(transcriptPath)).equals(bytes));
  assert.equal((await readdir(root)).filter(name => name.includes('pilotdeck-rewind')).length, 0);
});
