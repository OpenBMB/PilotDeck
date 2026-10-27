import assert from 'node:assert/strict';
import test from 'node:test';
import { createNodeSessionCatalog } from '../../src/session/catalog/NodeSessionCatalog.js';
import { createProjectSessionTranscriptReader, type SessionReadSideModuleAssemblySnapshot } from '../../src/session/history/ProjectSessionTranscriptReader.js';
import { createProjectSessionReadSideBundle } from '../../src/session/history/ProjectSessionReadSideBundle.js';
import { sessionModuleAssembly } from '../../src/session/storage/SessionModuleAssembly.js';
import type { ProjectSessionStorageProvider } from '../../src/session/storage/ProjectSessionStorageProvider.js';
import { InMemorySessionPersistence } from '../../src/session/persistence/InMemorySessionPersistence.js';
import { InMemorySessionProjectionCheckpointStore } from '../../src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.js';
import { nodeProjectSessionStorageProvider } from '../../src/session/storage/ProjectSessionStorageProvider.js';

test('W4 native catalog and reader snapshots retain exact selected producer records without acquiring resources', async () => {
  const native = createProjectSessionReadSideBundle();
  const nativeSnapshot = native.getModuleAssemblySnapshot();
  const nativeReader = nativeSnapshot.bindings.find(binding => binding.value === native.transcriptReader)!.record;
  const nativeProvider = nativeSnapshot.bindings.find(binding => binding.value === nodeProjectSessionStorageProvider)!.record;
  assert.ok(nativeReader.requires.some(dependency => dependency.providerId === nativeProvider.instanceId && dependency.methods.includes('create')));
  assert.ok(nativeSnapshot.bindings.some(binding => binding.value === native.catalog && binding.record.provides.some(port => port.port === 'SessionCatalogPort')));
  let creates = 0, loads = 0;
  const persistence = new InMemorySessionPersistence();
  const load = persistence.load.bind(persistence);
  persistence.load = () => { loads++; return load(); };
  const catalog = createNodeSessionCatalog();
  const provider: ProjectSessionStorageProvider & { getModuleAssemblySnapshot(): SessionReadSideModuleAssemblySnapshot } = {
    create() { creates++; return { persistence, projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore() }; }, catalog,
    getModuleAssemblySnapshot: () => supplied,
  };
  const record = sessionModuleAssembly({ moduleId: 'original.persistence.provider', scope: { kind: 'operation', id: 'w4-provider' },
    implementationId: 'controlled-original-provider', owner: 'original backend owner', port: provider, requiredMethods: ['create'], entities: [], state: [],
    lifecycle: { activate: 'none', ready: 'per read', stopAccepting: 'caller', drain: 'original load', dispose: 'per read original helper', rollback: 'original error' } });
  const supplied = Object.freeze({ records: Object.freeze([record]), bindings: Object.freeze([{ value: provider, record }]) });
  const reader = createProjectSessionTranscriptReader({ storageProvider: provider });
  const first = reader.getModuleAssemblySnapshot();
  assert.equal(reader.getModuleAssemblySnapshot(), first); assert.ok(first.records.includes(record));
  assert.ok(first.bindings.some(binding => binding.value === provider && binding.record === record));
  const own = first.bindings.find(binding => binding.value === reader)!.record;
  assert.deepEqual(own.provides[0].methods, ['read', 'readUserPromptDigest']);
  assert.deepEqual(own.requires, [{ providerId: record.instanceId, port: record.provides[0].port, version: record.provides[0].version, methods: ['create'] }]);
  const catalogSnapshot = catalog.getModuleAssemblySnapshot();
  assert.equal(catalog.getModuleAssemblySnapshot(), catalogSnapshot); assert.equal(catalogSnapshot.bindings[0].value, catalog);
  assert.equal(catalogSnapshot.records[0].provides[0].port, 'SessionCatalogPort');
  const bundle = createProjectSessionReadSideBundle({ storageProvider: provider, sessionCatalog: catalog, sessionTranscriptReader: reader });
  assert.equal(bundle.catalog, catalog); assert.equal(bundle.transcriptReader, reader);
  const composed = bundle.getModuleAssemblySnapshot(); assert.equal(bundle.getModuleAssemblySnapshot(), composed);
  for (const original of [...first.records, ...catalogSnapshot.records]) assert.ok(composed.records.includes(original));
  assert.equal(creates, 0); assert.equal(loads, 0);
  const input = { projectRoot: '/virtual/w4-project', pilotHome: '/virtual/w4-home', sessionId: 'w4-history' };
  await reader.read(input); await reader.readUserPromptDigest({ ...input, maxPrompts: 2, maxPromptLength: 10 });
  assert.equal(creates, 2); assert.equal(loads, 2);
});

test('W4 opaque ports remain partial and supplied malformed metadata refuses before backend acquisition', async () => {
  let creates = 0;
  const failure = new Error('original load failure');
  const provider: ProjectSessionStorageProvider = { create() { creates++; return {
    persistence: { async append() {}, async load() { throw failure; }, async flush() {} },
    projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
  }; } };
  const reader = createProjectSessionTranscriptReader({ storageProvider: provider });
  const own = reader.getModuleAssemblySnapshot().bindings.find(binding => binding.value === reader)!.record;
  assert.deepEqual(own.requires, []); assert.match(own.observation.gaps, /opaque.*partial/);
  const catalog = { async list() { return []; } };
  const override = { async read() { return { entries: [], diagnostics: [] }; }, async readUserPromptDigest() { return { prompts: [] }; } };
  const opaque = createProjectSessionReadSideBundle({ sessionCatalog: catalog, sessionTranscriptReader: override });
  assert.deepEqual(opaque.getModuleAssemblySnapshot().records, []);
  assert.equal(opaque.catalog, catalog); assert.equal(opaque.transcriptReader, override);
  assert.equal(creates, 0);
  await assert.rejects(reader.read({ projectRoot: '/virtual/w4-project', pilotHome: '/virtual/w4-home', sessionId: 'history' }), error => error === failure);
  assert.equal(creates, 1);
  assert.throws(() => createProjectSessionTranscriptReader({ storageProvider: Object.assign({}, provider, { getModuleAssemblySnapshot: true }) as never }), /must be a function/);
  assert.throws(() => createProjectSessionTranscriptReader({ storageProvider: Object.assign({}, provider, { getModuleAssemblySnapshot: () => ({ records: [], bindings: [] }) }) }), /Exact selected.*binding/);
  const metadataError = new Error('original snapshot error');
  assert.throws(() => createProjectSessionReadSideBundle({ sessionCatalog: Object.assign(catalog, { getModuleAssemblySnapshot() { throw metadataError; } }), sessionTranscriptReader: override }), error => error === metadataError);
  assert.equal(creates, 1);
});

test('W4 each read awaits one original close and preserves load/validation/cleanup errors', async () => {
  let closes = 0, release!: () => void;
  const held = new Promise<void>(done => { release = done; });
  const loadError = new Error('original load'), closeError = new Error('original close');
  let mode: 'held' | 'load' | 'both' | 'validation' | 'close' = 'held';
  const provider: ProjectSessionStorageProvider = { create() { const selected = mode; return {
    persistence: { async append() {}, async flush() {}, async load() {
      if (selected === 'load' || selected === 'both') throw loadError;
      return { entries: selected === 'validation' ? [{ type: 'session_metadata', sessionId: 'foreign', sequence: 1, createdAt: '2026-10-26T00:00:00Z' }] as never : [], diagnostics: [] };
    }, async close() { closes++; if (selected === 'held') await held; if (selected === 'both' || selected === 'close') throw closeError; } },
    projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
  }; } };
  const reader = createProjectSessionTranscriptReader({ storageProvider: provider });
  const input = { projectRoot: '/virtual/w4-project', pilotHome: '/virtual/w4-home', sessionId: 'history' };
  let settled = false; const pending = reader.read(input).then(() => { settled = true; });
  await new Promise(done => setImmediate(done)); assert.equal(closes, 1); assert.equal(settled, false);
  release(); await pending;
  mode = 'load'; await assert.rejects(reader.read(input), error => error === loadError); assert.equal(closes, 2);
  mode = 'both'; await assert.rejects(reader.read(input), error => error instanceof AggregateError && error.errors[0] === loadError && error.errors[1] === closeError); assert.equal(closes, 3);
  mode = 'close'; await assert.rejects(reader.read(input), error => error === closeError); assert.equal(closes, 4);
  mode = 'validation'; await assert.rejects(reader.read(input)); assert.equal(closes, 5);
});
