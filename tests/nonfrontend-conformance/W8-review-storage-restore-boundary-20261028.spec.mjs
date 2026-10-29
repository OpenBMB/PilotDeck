import assert from 'node:assert/strict';
import {mkdir, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W8_CHECKPOINT_CANDIDATE;
const root = process.env.W8_RESTORE_ARTIFACT;
assert(candidate); assert(root);
const load = relative => import(pathToFileURL(path.join(candidate, 'dist/src/session', relative)));
const {createAgentProjectSessionStorage} = await load('storage/ProjectSessionStorage.js');
const {nodeProjectSessionStorageProvider} = await load('storage/ProjectSessionStorageProvider.js');
const {encodeTranscriptEntry} = await load('transcript/TranscriptFormat.js');
const {AGENT_TRANSCRIPT_PROJECTION_NAMES} = await load('projection/AgentTranscriptProjections.js');

test('W8 original storage restore preserves future cache and transcript without save append or upgrade', async () => {
  const counters = {create: 0, load: 0, append: 0, acquireWriter: 0, upgradeFormat: 0, save: 0};
  const phases = [];
  let storage, disposed = false;
  const wrap = (port, selected) => new Proxy(port, {get(target, key) {
    const value = Reflect.get(target, key, target);
    if (typeof value !== 'function') return value;
    return (...args) => {if (selected.includes(key)) counters[key]++; return value.apply(target, args);};
  }});
  const provider = {create(input) {
    counters.create++;
    const native = nodeProjectSessionStorageProvider.create(input);
    return {persistence: wrap(native.persistence, ['load', 'append', 'acquireWriter', 'upgradeFormat']),
      projectionCheckpointStore: wrap(native.projectionCheckpointStore, ['load', 'save'])};
  }};
  try {
    storage = createAgentProjectSessionStorage({projectRoot: path.join(root, 'project'),
      pilotHome: path.join(root, 'pilot-home'), sessionId: 'restore-original-session', storageProvider: provider});
    await mkdir(path.dirname(storage.transcriptPath), {recursive: true});
    const entry = {type: 'session_metadata', sessionId: 'restore-original-session', turnId: 'original-turn',
      sequence: 1, createdAt: '2026-10-28T00:00:00.000Z', entryId: 'original-entry', parentEntryId: null,
      metadata: {title: 'Original restored title'}};
    const transcript = Buffer.from(encodeTranscriptEntry(entry) + '\n');
    const future = Buffer.from(JSON.stringify({format: 'pilotdeck.session-projections', version: 999,
      sessionId: entry.sessionId, asOfSequence: -1, anchor: null, projections: {}}) + '\n');
    await writeFile(storage.transcriptPath, transcript); await writeFile(storage.projectionCheckpointPath, future);
    const transcriptStat = await stat(storage.transcriptPath, {bigint: true});
    const cacheStat = await stat(storage.projectionCheckpointPath, {bigint: true});
    for (let iteration = 1; iteration <= 2; iteration++) {
      const restored = await storage.restore();
      assert.equal(restored.entries.length, 1); assert.deepEqual(restored.diagnostics, []);
      assert.equal(storage.events.snapshotState().sequence, 1);
      const snapshot = storage.projections.snapshot([AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata]);
      assert.equal(snapshot.values[AGENT_TRANSCRIPT_PROJECTION_NAMES.metadata].title, 'Original restored title');
      assert.equal(counters.save, 0); assert.equal(counters.append, 0); assert.equal(counters.upgradeFormat, 0);
      assert.deepEqual(await readFile(storage.transcriptPath), transcript);
      assert.deepEqual(await readFile(storage.projectionCheckpointPath), future);
      assert.equal((await stat(storage.transcriptPath, {bigint: true})).mtimeNs, transcriptStat.mtimeNs);
      assert.equal((await stat(storage.projectionCheckpointPath, {bigint: true})).mtimeNs, cacheStat.mtimeNs);
      phases.push({phase: 'restore', iteration, counters: {...counters}, snapshot,
        transcriptUnchanged: true, futureCacheUnchanged: true,
        directoryEntries: await readdir(path.dirname(storage.transcriptPath))});
    }
    await storage.flush();
    assert.equal(counters.save, 1); assert.equal(counters.append, 0); assert.equal(counters.upgradeFormat, 0);
    const regenerated = JSON.parse(await readFile(storage.projectionCheckpointPath, 'utf8'));
    assert.equal(regenerated.version, 1); assert.equal(regenerated.asOfSequence, 1);
    assert.equal(regenerated.anchor.entryId, 'original-entry');
    assert.deepEqual(await readFile(storage.transcriptPath), transcript);
    phases.push({phase: 'explicit-flush', counters: {...counters}, regeneratedVersion: regenerated.version});
    await storage.dispose(); disposed = true;
    assert.equal(counters.save, 2, 'initialized storage dispose explicitly flushes cache again');
    assert.equal(counters.append, 0); assert.equal(counters.upgradeFormat, 0); assert.equal(counters.create, 1);
    assert.deepEqual(await readFile(storage.transcriptPath), transcript);
    phases.push({phase: 'initialized-dispose', counters: {...counters},
      directoryEntries: await readdir(path.dirname(storage.transcriptPath))});
  } finally {
    if (storage && !disposed) await storage.dispose();
    await writeFile(path.join(root, 'observations.json'), JSON.stringify({phases, counters, disposed}, null, 2));
  }
});
