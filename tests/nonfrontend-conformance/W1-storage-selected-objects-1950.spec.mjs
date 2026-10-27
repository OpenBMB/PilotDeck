import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const load = file => import(pathToFileURL(path.join(process.env.W1_SESSION_CANDIDATE, file)));
const { createAgentProjectSessionStorage } = await load('src/session/storage/ProjectSessionStorage.ts');
const { combineSessionModuleAssemblySnapshots, sessionModuleAssemblySnapshot } = await load('src/session/storage/SessionModuleAssembly.ts');
const existing = ['storage', 'persistence', 'events', 'transcript', 'projections', 'projectionCheckpointStore', 'projectionCheckpointBinding'];
const additions = ['projectionRegistry', 'persistenceBinding'];
const options = sessionId => ({ projectRoot: process.env.W1_ARTIFACT_ROOT, pilotHome: process.env.W1_ARTIFACT_ROOT, sessionId });
const selected = (storage, name) => name === 'storage' ? storage : storage[name];
function binding(snapshot, value) {
  const rows = snapshot.bindings.filter(row => row.value === value);
  assert.equal(rows.length, 1, 'Each original selected storage object must have one producer binding');
  assert.ok(snapshot.records.includes(rows[0].record));
  return rows[0];
}
function retained(storage, snapshot) {
  assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
  const merged = combineSessionModuleAssemblySnapshots([snapshot, snapshot]);
  for (const name of [...existing, ...additions]) {
    const before = binding(snapshot, selected(storage, name));
    const after = binding(merged, selected(storage, name));
    assert.equal(after.record, before.record, name);
    assert.equal(after.value, before.value, name);
  }
}

test('original selected projectionRegistry and persistenceBinding retain exact producer bindings', async () => {
  const storage = createAgentProjectSessionStorage(options('selected'));
  try {
    const snapshot = storage.getModuleAssemblySnapshot();
    for (const name of additions) binding(snapshot, storage[name]);
    retained(storage, snapshot);
    const originalRecords = existing.map(name => binding(snapshot, selected(storage, name)).record);
    const originalIds = originalRecords.map(record => record.instanceId);
    const originalBytes = JSON.stringify(originalRecords);
    const second = createAgentProjectSessionStorage(options('other-selected'));
    try {
      const other = second.getModuleAssemblySnapshot();
      for (const name of additions) {
        const first = binding(snapshot, storage[name]), next = binding(other, second[name]);
        assert.notEqual(first.value, next.value); assert.notEqual(first.record, next.record);
        assert.notEqual(first.record.instanceId, next.record.instanceId);
      }
      assert.deepEqual(originalRecords.map(record => record.instanceId), originalIds);
      assert.equal(JSON.stringify(originalRecords), originalBytes);
    } finally { await second.dispose(); }
    const promise = storage.dispose(); assert.equal(storage.dispose(), promise); await promise;
    retained(storage, snapshot);
    assert.equal(storage.persistenceBinding.active, false);
  } finally { await storage.dispose(); }
});

test('negative controls preserve original restore and held failed cleanup with stable historical bindings', async () => {
  const loadError = new Error('original selected restore failure'), closeError = new Error('original selected close failure');
  let loads = 0, closes = 0, release, entered;
  const held = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  const persistence = { async load() { loads++; throw loadError; }, async append() {}, async flush() {},
    async close() { closes++; entered(); await held; throw closeError; } };
  const checkpoint = { async load() { return undefined; }, async save() {} };
  const storage = createAgentProjectSessionStorage({ ...options('failed'), storageProvider: {
    create() { return { persistence, projectionCheckpointStore: checkpoint }; },
  } });
  const snapshot = storage.getModuleAssemblySnapshot();
  retained(storage, snapshot); assert.deepEqual([loads, closes], [0, 0]);
  for (const name of additions) {
    const original = binding(snapshot, storage[name]);
    assert.throws(() => sessionModuleAssemblySnapshot(snapshot.records, [{ value: original.value, record: structuredClone(original.record) }]), /original record/);
    assert.throws(() => sessionModuleAssemblySnapshot(snapshot.records, [{ value: {}, record: original.record }]), /requires/);
    assert.deepEqual(original.record.state, [], 'No second authority');
  }
  await assert.rejects(storage.restore(), error => error === loadError);
  const promise = storage.dispose(); const rejection = assert.rejects(promise, error => error instanceof AggregateError && error.errors.length === 1 && error.errors[0] === closeError);
  try {
    await started; assert.equal(storage.dispose(), promise); retained(storage, snapshot);
    assert.equal(closes, 1); assert.equal(storage.persistenceBinding.active, false);
  } finally { release(); }
  await rejection; assert.equal(storage.dispose(), promise); retained(storage, snapshot);
  assert.deepEqual([loads, closes], [1, 1]);
});
