import assert from 'node:assert/strict';
import {mkdir, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W8_CHECKPOINT_CANDIDATE, root = process.env.W8_RESTORE_ARTIFACT;
assert(candidate); assert(root);
const {createAgentProjectSessionStorage} = await import(pathToFileURL(path.join(candidate,
  'dist/src/session/storage/ProjectSessionStorage.js')));
const {nodeProjectSessionStorageProvider} = await import(pathToFileURL(path.join(candidate,
  'dist/src/session/storage/ProjectSessionStorageProvider.js')));

test('W8 original storage explicit transcript upgrade refuses future format without rewrite or backup', async () => {
  const counters = {append: 0, save: 0, upgradeFormat: 0}, observations = {};
  let storage;
  const wrap = port => new Proxy(port, {get(target, key) {
    const value = Reflect.get(target, key, target);
    return typeof value === 'function' ? (...args) => {
      if (Object.hasOwn(counters, key)) counters[key]++;
      return value.apply(target, args);
    } : value;
  }});
  try {
    storage = createAgentProjectSessionStorage({projectRoot: path.join(root, 'project'),
      pilotHome: path.join(root, 'pilot-home'), sessionId: 'future-upgrade-session', storageProvider: {
        create(input) {const native = nodeProjectSessionStorageProvider.create(input);
          return {persistence: wrap(native.persistence), projectionCheckpointStore: wrap(native.projectionCheckpointStore)};}
      }});
    await mkdir(path.dirname(storage.transcriptPath), {recursive: true});
    const future = Buffer.from(JSON.stringify({type: 'session_metadata', sessionId: 'future-upgrade-session',
      turnId: 'original-turn', sequence: 1, createdAt: '2026-10-28T00:00:00.000Z', entryId: 'original-future-entry',
      parentEntryId: null, metadata: {title: 'Future data'}, transcriptFormatVersion: 999}) + '\n');
    await writeFile(storage.transcriptPath, future);
    const before = await stat(storage.transcriptPath, {bigint: true});
    const read = await storage.persistence.load();
    assert.deepEqual(read.entries, []);
    assert(read.diagnostics.some(row => row.code === 'transcript_format_unsupported' && row.severity === 'error'));
    assert.equal(counters.upgradeFormat, 0);
    await assert.rejects(storage.restore(), /error diagnostics; recovery refused/);
    assert.equal(storage.events.snapshotState().sequence, 0);
    assert.equal(counters.upgradeFormat, 0);
    await assert.rejects(storage.persistence.upgradeFormat(), /Cannot upgrade an invalid session transcript/);
    assert.deepEqual(counters, {append: 0, save: 0, upgradeFormat: 1});
    assert.deepEqual(await readFile(storage.transcriptPath), future);
    assert.equal((await stat(storage.transcriptPath, {bigint: true})).mtimeNs, before.mtimeNs);
    const entries = await readdir(path.dirname(storage.transcriptPath));
    assert.deepEqual(entries, ['future-upgrade-session.jsonl', 'future-upgrade-session.jsonl.writer.lock']);
    observations.beforeDispose = {counters: {...counters}, diagnostics: read.diagnostics,
      transcriptUnchanged: true, directoryEntries: entries, restoredSequence: storage.events.snapshotState().sequence};
    const transcriptPath = storage.transcriptPath;
    await storage.dispose(); storage = undefined;
    assert.deepEqual(await readFile(transcriptPath), future);
    const afterDisposeEntries = await readdir(path.dirname(transcriptPath));
    assert.deepEqual(afterDisposeEntries, ['future-upgrade-session.jsonl']);
    observations.afterDispose = {counters: {...counters}, transcriptUnchanged: true, directoryEntries: afterDisposeEntries};
  } finally {
    await storage?.dispose();
    await writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
  }
});
