import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const load = file => import(pathToFileURL(path.join(process.env.W8_SESSION_CANDIDATE, file)));
const { createAgentProjectSessionStorage } = await load('src/session/storage/ProjectSessionStorage.ts');
const { combineSessionModuleAssemblySnapshots, sessionModuleAssemblySnapshot } =
  await load('src/session/storage/SessionModuleAssembly.ts');

const existing = ['storage', 'persistence', 'events', 'transcript', 'projections',
  'projectionCheckpointStore', 'projectionCheckpointBinding'];
const added = ['projectionRegistry', 'persistenceBinding'];
const options = sessionId => ({
  projectRoot: process.env.W8_ARTIFACT_ROOT,
  pilotHome: process.env.W8_ARTIFACT_ROOT,
  sessionId,
});
const selected = (storage, name) => name === 'storage' ? storage : storage[name];
const oneBinding = (snapshot, value) => {
  const rows = snapshot.bindings.filter(binding => binding.value === value);
  assert.equal(rows.length, 1, 'Each selected storage object must have one exact producer binding');
  assert.ok(snapshot.records.includes(rows[0].record));
  return rows[0];
};
const assertAllBindings = (storage, snapshot) => {
  for (const name of [...existing, ...added]) {
    const binding = oneBinding(snapshot, selected(storage, name));
    assert.equal(binding.value, selected(storage, name), name);
    assert.ok(snapshot.records.includes(binding.record), name);
  }
};

test('independent selected storage snapshot retains original objects and records', async () => {
  const storage = createAgentProjectSessionStorage(options('independent-selected'));
  const snapshot = storage.getModuleAssemblySnapshot();
  assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
  assertAllBindings(storage, snapshot);
  const recordsBefore = [...snapshot.records];
  const serializedBefore = JSON.stringify(recordsBefore);
  const merged = combineSessionModuleAssemblySnapshots([snapshot, snapshot]);
  for (const name of [...existing, ...added]) {
    const before = oneBinding(snapshot, selected(storage, name));
    const after = oneBinding(merged, selected(storage, name));
    assert.equal(after.record, before.record, name);
    assert.equal(after.value, before.value, name);
  }
  assert.deepEqual(snapshot.records, recordsBefore);
  assert.equal(JSON.stringify(snapshot.records), serializedBefore);
  const other = createAgentProjectSessionStorage(options('independent-other'));
  try {
    const otherSnapshot = other.getModuleAssemblySnapshot();
    for (const name of [...existing, ...added]) {
      const first = oneBinding(snapshot, selected(storage, name));
      const second = oneBinding(otherSnapshot, selected(other, name));
      assert.notEqual(first.value, second.value, name);
      assert.notEqual(first.record, second.record, name);
      assert.notEqual(first.record.instanceId, second.record.instanceId, name);
    }
  } finally {
    await other.dispose();
  }
  const disposePromise = storage.dispose();
  assert.equal(storage.dispose(), disposePromise);
  await disposePromise;
  assert.equal(storage.persistenceBinding.active, false);
  assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
  assert.deepEqual(snapshot.records, recordsBefore);
  assert.equal(JSON.stringify(snapshot.records), serializedBefore);
});

test('independent failed restore and cleanup retain historical snapshot', async () => {
  const loadError = new Error('independent restore failure');
  const closeError = new Error('independent close failure');
  let loads = 0;
  let closes = 0;
  let release;
  let entered;
  const held = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  const persistence = {
    async load() { loads++; throw loadError; },
    async append() {},
    async flush() {},
    async close() { closes++; entered(); await held; throw closeError; },
  };
  const checkpoint = { async load() { return undefined; }, async save() {} };
  const storage = createAgentProjectSessionStorage({
    ...options('independent-failure'),
    storageProvider: { create() { return { persistence, projectionCheckpointStore: checkpoint }; } },
  });
  const snapshot = storage.getModuleAssemblySnapshot();
  assertAllBindings(storage, snapshot);
  await assert.rejects(storage.restore(), error => error === loadError);
  const disposePromise = storage.dispose();
  const rejection = assert.rejects(disposePromise, error =>
    error instanceof AggregateError && error.errors.length === 1 && error.errors[0] === closeError);
  try {
    await started;
    assert.equal(storage.dispose(), disposePromise);
    assert.equal(closes, 1);
    assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
    assertAllBindings(storage, snapshot);
    assert.deepEqual(snapshot.records.map(record => record.instanceId),
      snapshot.records.map(record => record.instanceId));
  } finally {
    release();
  }
  await rejection;
  assert.equal(storage.dispose(), disposePromise);
  assert.equal(loads, 1);
  assert.equal(closes, 1);
  assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
  assertAllBindings(storage, snapshot);
});
