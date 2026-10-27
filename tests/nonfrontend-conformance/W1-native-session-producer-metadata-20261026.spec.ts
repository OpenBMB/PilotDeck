import assert from 'node:assert/strict';
import test from 'node:test';
import { createProjectSessionDataPlane } from '../../src/session/storage/ProjectSessionDataPlane.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { sessionModuleAssemblySnapshot } from '../../src/session/storage/SessionModuleAssembly.js';
import type { ProjectSessionStorageProvider } from '../../src/session/storage/ProjectSessionStorageProvider.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';

test('session data-plane and native provider snapshots retain exact selected values and records', () => {
  const plane = createProjectSessionDataPlane({ projectId: '/project' });
  const snapshot = plane.getModuleAssemblySnapshot!();
  assert.equal(snapshot.bindings.find(binding => binding.record.provides[0]?.port === 'session.data-plane.persistence')?.value, plane.persistence);
  assert.equal(snapshot.bindings.find(binding => binding.record.provides[0]?.port === 'session.data-plane.catalog')?.value, plane.catalog);
  const providerSnapshot = plane.persistence.getModuleAssemblySnapshot!();
  assert.ok(providerSnapshot.bindings.some(binding => binding.value === plane.persistence));
  assert.equal(plane.getModuleAssemblySnapshot!().records[0], snapshot.records[0]);
  assert.equal(plane.getModuleAssemblySnapshot!(), snapshot);
});

test('observed data plane binds the published facades and preserves delegate rejection', async () => {
  const original = new Error('original fork refusal');
  let calls = 0;
  const fork = { async fork() { calls++; throw original; } };
  const plane = createProjectSessionDataPlane({ projectId: '/observed', fork, observation: new RuntimeObservation() });
  assert.notEqual(plane.fork, fork);
  const snapshot = plane.getModuleAssemblySnapshot!();
  assert.equal(snapshot.bindings.find(binding => binding.record.moduleId === 'session.data-plane.fork')?.value, plane.fork);
  assert.equal(snapshot.bindings.find(binding => binding.record.moduleId === 'session.data-plane.replacement')?.value, plane.replacement);
  assert.equal(calls, 0);
  await assert.rejects(plane.fork.fork({ sourceSessionId: 'source' } as never), error => error === original);
  assert.equal(calls, 1);
});

test('foreign session producer bindings are refused before composition', () => {
  const plane = createProjectSessionDataPlane();
  const record = plane.getModuleAssemblySnapshot!().records[0]!;
  assert.throws(() => sessionModuleAssemblySnapshot([], [{ value: plane.persistence, record }]), /original record/);
  assert.throws(() => sessionModuleAssemblySnapshot([record], [{ value: {}, record }]), /requires create/);
  let creates = 0;
  const provider = { create() { creates++; throw new Error('must not acquire'); },
    getModuleAssemblySnapshot: () => ({ records: [], bindings: [] }) };
  assert.throws(() => createAgentProjectSessionStorage({ projectRoot: '/fixture', pilotHome: '/fixture', sessionId: 'refusal',
    storageProvider: provider }), /Exact selected session persistence/);
  assert.equal(creates, 0);
});

test('storage metadata observes original lifecycle without acquiring a second disposer', async () => {
  let closes = 0;
  const provider: ProjectSessionStorageProvider = {
    create() {
      const persistence = {
        async load() { return { entries: [], diagnostics: [] }; },
        async append() {},
        async flush() {},
        async close() { closes += 1; },
      };
      return { persistence, projectionCheckpointStore: { async load() { return undefined; }, async save() {} } };
    },
  };
  const storage = createAgentProjectSessionStorage({
    projectRoot: '/private/tmp/w1-session-producer', pilotHome: '/private/tmp/w1-session-producer',
    sessionId: 'session', storageProvider: provider,
  });
  const snapshot = storage.getModuleAssemblySnapshot!();
  assert.equal(snapshot.bindings.find(binding => binding.record.contract === 'AgentTranscriptWriter')?.value, storage.transcript);
  assert.equal(snapshot.bindings.find(binding => binding.record.contract === 'SessionProjectionDriver')?.value, storage.projections);
  assert.equal(storage.getModuleAssemblySnapshot!(), snapshot);
  const dispose = storage.dispose();
  assert.equal(storage.dispose(), dispose);
  await dispose;
  assert.equal(closes, 1);
});

test('storage snapshot preserves backend identity, original errors and cached failed disposal', async () => {
  const loadError = new Error('original load refusal'), closeError = new Error('original close refusal');
  let loads = 0, closes = 0;
  const persistence = { async load(): Promise<never> { loads++; throw loadError; }, async append() {}, async flush() {},
    async close() { closes++; throw closeError; } };
  const checkpoint = { async load() { return undefined; }, async save() {} };
  const storage = createAgentProjectSessionStorage({ projectRoot: '/fixture', pilotHome: '/fixture', sessionId: 'errors',
    storageProvider: { create: () => ({ persistence, projectionCheckpointStore: checkpoint }) } });
  const snapshot = storage.getModuleAssemblySnapshot!();
  assert.equal(snapshot.bindings.find(binding => binding.record.moduleId === 'session.persistence')?.value, persistence);
  assert.equal(snapshot.bindings.find(binding => binding.record.moduleId === 'session.persistence.facade')?.value, storage.persistence);
  assert.equal(snapshot.bindings.find(binding => binding.record.moduleId === 'session.projection-checkpoint')?.value, checkpoint);
  assert.notEqual(storage.persistence, persistence);
  assert.equal(loads, 0); assert.equal(closes, 0);
  await assert.rejects(storage.restore(), error => error === loadError);
  const dispose = storage.dispose();
  assert.equal(storage.dispose(), dispose);
  await assert.rejects(dispose, error => error instanceof AggregateError && error.errors.includes(closeError));
  assert.equal(closes, 1);
  assert.equal(storage.getModuleAssemblySnapshot!(), snapshot);
});
