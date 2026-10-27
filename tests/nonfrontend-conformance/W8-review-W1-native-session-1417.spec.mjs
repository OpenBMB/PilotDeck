import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const load = file => import(pathToFileURL(path.join(process.env.W8_SESSION_CANDIDATE, file)));
const { createProjectSessionDataPlane } = await load('src/session/storage/ProjectSessionDataPlane.ts');
const { createAgentProjectSessionStorage } = await load('src/session/storage/ProjectSessionStorage.ts');
const { nodeProjectSessionStorageProvider } = await load('src/session/storage/ProjectSessionStorageProvider.ts');
const { sessionModuleAssembly, sessionModuleAssemblySnapshot, combineSessionModuleAssemblySnapshots } = await load('src/session/storage/SessionModuleAssembly.ts');
const { RuntimeObservation } = await load('src/agent/runtime/observation/RuntimeObservation.ts');
const binding = (snapshot, name) => { const found = snapshot.bindings.find(row => row.record.moduleId === name); assert.ok(found, name); return found; };
const edge = (snapshot, from, to, methods) => {
  const parent = binding(snapshot, from).record, child = binding(snapshot, to).record;
  assert.ok(parent.requires.some(row => row.providerId === child.instanceId && methods.every(method => row.methods.includes(method))), `${from} -> ${to}`);
};
const backend = () => ({ async load() { return { entries: [], diagnostics: [] }; }, async append() {}, async flush() {}, async close() {} });
const checkpoint = () => ({ async load() {}, async save() {} });
const options = (sessionId, storageProvider) => ({ projectRoot: process.env.W5_ARTIFACT_ROOT, pilotHome: process.env.PILOT_HOME, sessionId, storageProvider });
const providerRecord = provider => sessionModuleAssembly({ moduleId: 'IndependentSessionProvider', scope: { kind: 'process', id: 'independent' },
  implementationId: 'selected-test-provider', owner: 'W8-test-provider', port: provider, requiredMethods: ['create'], state: [], entities: [],
  lifecycle: { activate: 'select', ready: 'create', stopAccepting: 'caller', drain: 'caller', dispose: 'no owned resource', rollback: 'original error' } });

test('W8 original supplied record and exact published observation wrappers are retained without calls', async () => {
  let creates = 0, forks = 0, replacements = 0;
  const provider = { create() { creates++; return { persistence: backend(), projectionCheckpointStore: checkpoint() }; } };
  const record = providerRecord(provider), supplied = sessionModuleAssemblySnapshot([record], [{ record, value: provider }]);
  provider.getModuleAssemblySnapshot = () => supplied;
  const original = { refusal: 'exact delegate value' };
  const fork = { async fork() { forks++; throw original; } };
  const replacement = { async prepare() { replacements++; throw original; }, async finalize() { replacements++; throw original; }, recover() { return { outcomes: [] }; } };
  const plane = createProjectSessionDataPlane({ projectId: 'independent-project', persistenceProvider: provider, fork, replacement, observation: new RuntimeObservation() });
  const snapshot = plane.getModuleAssemblySnapshot();
  assert.equal(plane.getModuleAssemblySnapshot(), snapshot);
  assert.ok(snapshot.records.includes(record)); assert.ok(snapshot.bindings.some(row => row.record === record && row.value === provider));
  for (const name of ['persistence', 'catalog', 'fork', 'replacement', 'search']) assert.equal(binding(snapshot, `session.data-plane.${name}`).value, plane[name]);
  assert.notEqual(plane.fork, fork); assert.notEqual(plane.replacement, replacement);
  assert.deepEqual([creates, forks, replacements], [0, 0, 0]);
  await assert.rejects(plane.fork.fork({ sourceSessionId: 'original' }), error => error === original);
  await assert.rejects(plane.replacement.prepare({ sessionId: 'original' }), error => error === original);
  assert.deepEqual([creates, forks, replacements], [0, 1, 1]);
  const native = nodeProjectSessionStorageProvider.getModuleAssemblySnapshot();
  assert.equal(nodeProjectSessionStorageProvider.getModuleAssemblySnapshot(), native);
  assert.ok(native.bindings.some(row => row.value === nodeProjectSessionStorageProvider && row.record.provides.some(port => port.methods.includes('create'))));
});

test('W8 malformed supplied metadata refuses before provider create; opaque provider stays partial', async () => {
  for (const mode of ['empty', 'foreign-record', 'missing-method', 'foreign-value', 'not-function']) {
    let creates = 0;
    const provider = { create() { creates++; return { persistence: backend(), projectionCheckpointStore: checkpoint() }; } };
    const record = providerRecord(provider);
    const snapshots = {
      empty: { records: [], bindings: [] },
      'foreign-record': { records: [record], bindings: [{ record: structuredClone(record), value: provider }] },
      'missing-method': { records: [record], bindings: [{ record, value: {} }] },
      'foreign-value': { records: [record], bindings: [{ record, value: { create() {} } }] },
    };
    provider.getModuleAssemblySnapshot = mode === 'not-function' ? 1 : () => snapshots[mode];
    assert.throws(() => createAgentProjectSessionStorage(options(`refuse-${mode}`, provider)));
    assert.equal(creates, 0, mode);
  }
  const persistence = backend(), provider = { create: () => ({ persistence, projectionCheckpointStore: checkpoint() }) };
  const storage = createAgentProjectSessionStorage(options('opaque', provider));
  try { assert.equal(binding(storage.getModuleAssemblySnapshot(), 'session.persistence').record.requires.length, 0); }
  finally { await storage.dispose(); }
});

test('W8 exact backend facade writer projection checkpoint and all dependency edges remain original', async () => {
  const persistence = backend(), store = checkpoint(); let creates = 0, calls = 0;
  const provider = { create() { creates++; return { persistence, projectionCheckpointStore: store }; } };
  const record = providerRecord(provider), supplied = sessionModuleAssemblySnapshot([record], [{ record, value: provider }]);
  provider.getModuleAssemblySnapshot = () => { calls++; return supplied; };
  const storage = createAgentProjectSessionStorage(options('graph', provider));
  try {
    const snapshot = storage.getModuleAssemblySnapshot();
    for (let i = 0; i < 3; i++) assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
    assert.deepEqual([creates, calls], [1, 1]);
    assert.ok(snapshot.records.includes(record));
    const values = { 'session.storage-runtime': storage, 'session.persistence': persistence, 'session.persistence.facade': storage.persistence,
      SessionEventStore: storage.events, AgentTranscriptWriter: storage.transcript, SessionProjectionDriver: storage.projections,
      'session.projection-checkpoint': store, SessionProjectionCheckpointBinding: storage.projectionCheckpointBinding };
    for (const [name, value] of Object.entries(values)) assert.equal(binding(snapshot, name).value, value, name);
    assert.notEqual(persistence, storage.persistence);
    for (const [from, to, methods] of [
      ['session.persistence', 'IndependentSessionProvider', ['create']], ['session.persistence.facade', 'session.persistence', ['load', 'append', 'flush']],
      ['SessionEventStore', 'session.persistence.facade', ['load', 'append', 'flush']], ['AgentTranscriptWriter', 'SessionEventStore', ['append']],
      ['SessionProjectionDriver', 'SessionEventStore', ['subscribe']], ['SessionProjectionCheckpointBinding', 'session.projection-checkpoint', ['load', 'save']],
      ['SessionProjectionCheckpointBinding', 'SessionEventStore', ['read']], ['SessionProjectionCheckpointBinding', 'SessionProjectionDriver', ['snapshot']],
      ['session.storage-runtime', 'AgentTranscriptWriter', ['recordSessionEvent']], ['session.storage-runtime', 'SessionProjectionCheckpointBinding', ['dispose']],
    ]) edge(snapshot, from, to, methods);
    assert.ok(binding(snapshot, 'session.persistence').record.state.some(row => row.kind === 'authority' && row.entity === 'session.transcript'));
    assert.ok(binding(snapshot, 'session.projection-checkpoint').record.state.every(row => row.kind === 'cache'));
    assert.ok(binding(snapshot, 'SessionProjectionDriver').record.state.every(row => row.kind === 'projection'));
    assert.ok(binding(snapshot, 'AgentTranscriptWriter').record.provides.some(port => port.port === 'AgentTranscriptWriter' && port.methods.includes('recordSessionEvent')));
    const merged = combineSessionModuleAssemblySnapshots([snapshot, snapshot]);
    assert.equal(binding(merged, 'AgentTranscriptWriter').record, binding(snapshot, 'AgentTranscriptWriter').record);
  } finally { await storage.dispose(); }
});

test('W8 metadata reads preserve original restore failure and exact failed disposal promise with one close', async () => {
  const originalLoad = new Error('W8 original load'), originalClose = new Error('W8 original close');
  let loads = 0, closes = 0;
  const persistence = { ...backend(), async load() { loads++; throw originalLoad; }, async close() { closes++; throw originalClose; } };
  const storage = createAgentProjectSessionStorage(options('failure', { create: () => ({ persistence, projectionCheckpointStore: checkpoint() }) }));
  const snapshot = storage.getModuleAssemblySnapshot();
  assert.deepEqual([loads, closes], [0, 0]);
  await assert.rejects(storage.restore(), error => error === originalLoad);
  assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
  const first = storage.dispose(); assert.equal(storage.dispose(), first);
  await assert.rejects(first, error => error instanceof AggregateError && error.errors.includes(originalClose));
  assert.equal(storage.dispose(), first); assert.deepEqual([loads, closes], [1, 1]);
});

test('W8 metadata reads preserve successful flush then single cached storage disposal', async () => {
  const calls = [];
  const persistence = { ...backend(), async load() { calls.push('load'); return { entries: [], diagnostics: [] }; },
    async flush() { calls.push('flush'); }, async close() { calls.push('close'); } };
  const storage = createAgentProjectSessionStorage(options('success', { create: () => ({ persistence, projectionCheckpointStore: checkpoint() }) }));
  const snapshot = storage.getModuleAssemblySnapshot(); assert.deepEqual(calls, []);
  await storage.restore(); await storage.flush();
  const first = storage.dispose(); assert.equal(storage.dispose(), first); await first;
  assert.equal(storage.dispose(), first); assert.equal(calls.filter(call => call === 'close').length, 1);
  assert.ok(calls.indexOf('flush') < calls.indexOf('close'));
  assert.equal(storage.getModuleAssemblySnapshot(), snapshot);
});

test('W8 observed fork retains supplied original producer metadata alongside wrapper binding', () => {
  const fork = { async fork() { throw new Error('must not call'); } };
  const record = sessionModuleAssembly({ moduleId: 'IndependentForkProducer', scope: { kind: 'project', id: 'fork-original' },
    implementationId: 'original-fork', owner: 'OriginalForkOwner', port: fork, requiredMethods: ['fork'], state: [], entities: [],
    lifecycle: { activate: 'select', ready: 'original', stopAccepting: 'caller', drain: 'original', dispose: 'original', rollback: 'original error' } });
  const supplied = sessionModuleAssemblySnapshot([record], [{ record, value: fork }]);
  fork.getModuleAssemblySnapshot = () => supplied;
  const plain = createProjectSessionDataPlane({ projectId: 'plain', fork });
  assert.ok(plain.getModuleAssemblySnapshot().records.includes(record));
  const observed = createProjectSessionDataPlane({ projectId: 'observed', fork, observation: new RuntimeObservation() });
  const snapshot = observed.getModuleAssemblySnapshot();
  assert.equal(binding(snapshot, 'session.data-plane.fork').value, observed.fork);
  assert.notEqual(observed.fork, fork);
  assert.ok(snapshot.records.includes(record), 'Observation wrapper must retain supplied original fork producer record');
  assert.ok(snapshot.bindings.some(row => row.record === record && row.value === fork));
});
