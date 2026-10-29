import assert from 'node:assert/strict';
import {mkdir, readFile, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W8_CHECKPOINT_CANDIDATE, root = process.env.W8_RESTORE_ARTIFACT;
assert(candidate); assert(root);
const load = relative => import(pathToFileURL(path.join(candidate, 'dist/src/session', relative)));
const {createAgentProjectSessionStorage} = await load('storage/ProjectSessionStorage.js');
const {nodeProjectSessionStorageProvider} = await load('storage/ProjectSessionStorageProvider.js');
const {encodeTranscriptEntry} = await load('transcript/TranscriptFormat.js');

test('W8 original storage restores durable tool history without republishing committed effects', async () => {
  const counters = {append: 0, save: 0, upgradeFormat: 0}, publications = [], phases = [];
  const createdAt = '2026-10-28T00:00:00.000Z', sessionId = 'business-replay-session', turnId = 'original-turn';
  let storage, subscription;
  const wrap = port => new Proxy(port, {get(target, key) {
    const value = Reflect.get(target, key, target);
    return typeof value === 'function' ? (...args) => {
      if (Object.hasOwn(counters, key)) counters[key]++;
      return value.apply(target, args);
    } : value;
  }});
  try {
    storage = createAgentProjectSessionStorage({projectRoot: path.join(root, 'project'),
      pilotHome: path.join(root, 'pilot-home'), sessionId, storageProvider: {create(input) {
        const native = nodeProjectSessionStorageProvider.create(input);
        return {persistence: wrap(native.persistence), projectionCheckpointStore: wrap(native.projectionCheckpointStore)};
      }}});
    const drafts = [
      {type: 'turn_started'},
      {type: 'step_started', step: 1},
      {type: 'model_request', step: 1, request: {provider: 'historical-provider', model: 'historical-model', messages: []}},
      {type: 'tool_call', step: 1, call: {id: 'original-call', name: 'historical-business-write', input: {record: 0}}},
      {type: 'tool_result', step: 1, result: {type: 'success', toolCallId: 'original-call', toolName: 'historical-business-write',
        content: [{type: 'text', text: 'original effect already committed'}], startedAt: createdAt, completedAt: createdAt}},
      {type: 'step_completed', step: 1, outcome: 'completed'},
      {type: 'turn_result', result: {type: 'success', sessionId, turnId, stopReason: 'completed', usage: {},
        permissionDenials: [], turns: 1, startedAt: createdAt, completedAt: createdAt}},
    ];
    const history = drafts.map((draft, index) => ({...draft, sessionId, turnId, createdAt,
      sequence: index + 1, entryId: `original-${index + 1}`, parentEntryId: index ? `original-${index}` : null}));
    const transcript = Buffer.from(history.map(encodeTranscriptEntry).join('\n') + '\n');
    const future = Buffer.from(JSON.stringify({format: 'pilotdeck.session-projections', version: 999,
      sessionId, asOfSequence: -1, anchor: null, projections: {}}) + '\n');
    await mkdir(path.dirname(storage.transcriptPath), {recursive: true});
    await writeFile(storage.transcriptPath, transcript); await writeFile(storage.projectionCheckpointPath, future);
    const before = await stat(storage.transcriptPath, {bigint: true}), cacheBefore = await stat(storage.projectionCheckpointPath, {bigint: true});
    subscription = storage.events.subscribe(entry => {publications.push({type: entry.type, entryId: entry.entryId});});
    for (let iteration = 1; iteration <= 2; iteration++) {
      const restored = await storage.restore();
      assert.deepEqual(restored.entries, history); assert.deepEqual(restored.diagnostics, []);
      assert.deepEqual((await storage.events.read()).entries, history);
      assert.equal(storage.projections.snapshot([]).asOfSequence, history.length);
      assert.deepEqual(publications, []);
      assert.deepEqual(counters, {append: 0, save: 0, upgradeFormat: 0});
      assert.deepEqual(await readFile(storage.transcriptPath), transcript);
      assert.deepEqual(await readFile(storage.projectionCheckpointPath), future);
      assert.equal((await stat(storage.transcriptPath, {bigint: true})).mtimeNs, before.mtimeNs);
      assert.equal((await stat(storage.projectionCheckpointPath, {bigint: true})).mtimeNs, cacheBefore.mtimeNs);
      phases.push({phase: 'restore', iteration, originalEntries: history.length, originalTypes: history.map(row => row.type),
        sequence: storage.events.snapshotState().sequence, publications: [...publications], counters: {...counters},
        transcriptUnchanged: true, cacheUnchanged: true});
    }
    const fresh = await storage.events.append(sessionId, 'fresh-turn', {type: 'session_metadata',
      metadata: {title: 'New command after restore'}});
    assert.equal(fresh.sequence, 8); assert.equal(fresh.parentEntryId, 'original-7');
    assert.deepEqual(publications, [{type: 'session_metadata', entryId: fresh.entryId}]);
    assert.deepEqual(counters, {append: 1, save: 0, upgradeFormat: 0});
    phases.push({phase: 'fresh-original-commit-positive-control', publications: [...publications], counters: {...counters},
      sequence: fresh.sequence, parentEntryId: fresh.parentEntryId});
    subscription.dispose(); subscription = undefined;
    await storage.dispose(); storage = undefined;
  } finally {
    subscription?.dispose(); await storage?.dispose();
    await writeFile(path.join(root, 'observations.json'), JSON.stringify({phases, publications, counters,
      scope: 'Original committed-event subscription and native persistence boundary; no real tool/model dispatcher executed.'}, null, 2));
  }
});
