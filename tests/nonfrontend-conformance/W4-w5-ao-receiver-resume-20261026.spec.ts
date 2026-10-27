import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRuntime, createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { createApplyHandler, createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { nativeAutomationStorageAssembly } from '../../src/always-on/runtime/NativeAutomationStorageAssembly.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { createProjectSessionReadSideBundle } from '../../src/session/history/ProjectSessionReadSideBundle.js';
import type { DomainModuleAssemblySnapshot } from '../../src/agent/runtime/DomainModuleAssembly.js';

const gateway = {
  async *submitTurn() { assert.fail('No model turn'); },
  async abortTurn() { assert.fail('No abort'); },
  async closeSession() { assert.fail('No close'); },
};

test('W4 direct handler retains exact selected native read-side records before any apply', async () => {
  const readSide = createProjectSessionReadSideBundle();
  const original = readSide.getModuleAssemblySnapshot();
  let acquisitions = 0;
  const apply = createApplyHandler({ pilotHome: process.env.W5_ARTIFACT_ROOT!, agentGateway: gateway,
    sessionOverrides: new SessionConfigOverrides(), sessionCatalog: readSide.catalog,
    sessionTranscriptReader: readSide.transcriptReader,
    alwaysOnStorageProvider: { create() { acquisitions++; throw new Error('No storage before admission'); } } });
  const before = apply.getModuleAssemblySnapshot();
  const serialized = JSON.stringify(before.records);
  try {
    for (const value of [readSide.catalog, readSide.transcriptReader]) {
      const bindings = original.bindings.filter(binding => binding.value === value);
      assert.equal(bindings.length, 1);
      const exact = bindings[0]!;
      assert.ok(!exact.record.owner.startsWith('borrowed;'));
      assert.ok(before.records.includes(exact.record));
      assert.ok(before.bindings.some(binding => binding.value === value && binding.record === exact.record));
    }
    assert.equal(acquisitions, 0);
    await apply.stop();
    assert.equal(acquisitions, 0);
    for (const binding of original.bindings) {
      assert.ok(apply.getModuleAssemblySnapshot().bindings.some(item => item.value === binding.value && item.record === binding.record));
    }
    assert.equal(JSON.stringify(before.records), serialized);
  } finally { await apply.stop(); }
});

test('W4 malformed advertised selected metadata refuses across all four AO boundaries before effects', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'w4-refusal-'));
  const projectKey = join(home, 'project');
  await mkdir(projectKey);
  let effects = 0;
  const reader = { async read() { effects++; return { entries: [], diagnostics: [] }; },
    async readUserPromptDigest() { effects++; return { prompts: [] }; } };
  const provider = { create() { effects++; throw new Error('Must refuse before acquisition'); } };
  const lifecycle = { activate: 'none', ready: 'none', stopAccepting: 'none', drain: 'none', dispose: 'none', rollback: 'none' };
  const invalid = ['nonfunction', 'null', 'empty', 'foreign', 'wrong-port', 'missing-method', 'borrowed',
    'duplicate-producer', 'dangling', 'detached-binding'] as const;
  for (const kind of invalid) {
    const selected = { async list() { effects++; return []; }, getModuleAssemblySnapshot: undefined as unknown };
    const make = () => nativeAutomationStorageAssembly({ moduleId: 'SessionCatalogPort', value: selected,
      methods: ['list'], state: [], lifecycle });
    const original = make(), record = original.records[0]!;
    let snapshot: unknown = original;
    const replace = (next: typeof record): DomainModuleAssemblySnapshot => ({
      records: [next], bindings: [{ value: selected, record: next }],
    });
    if (kind === 'null') snapshot = null;
    if (kind === 'empty') snapshot = { records: [], bindings: [] };
    if (kind === 'foreign') snapshot = { records: [record], bindings: [{ value: { list: selected.list }, record }] };
    if (kind === 'wrong-port') snapshot = replace({ ...record, provides: record.provides.map(port => ({ ...port, port: 'ForeignPort' })) });
    if (kind === 'missing-method') snapshot = replace({ ...record, provides: record.provides.map(port => ({ ...port, methods: [] })) });
    if (kind === 'borrowed') snapshot = replace({ ...record, owner: 'borrowed;W4-control' });
    if (kind === 'duplicate-producer') {
      const second = make();
      snapshot = { records: [...original.records, ...second.records], bindings: [...original.bindings, ...second.bindings] };
    }
    if (kind === 'dangling') snapshot = replace({ ...record, requires: [{ providerId: 'missing', port: 'Missing', version: '1', methods: [] }] });
    if (kind === 'detached-binding') snapshot = { records: [record], bindings: [{ value: selected, record: { ...record } }] };
    selected.getModuleAssemblySnapshot = kind === 'nonfunction' ? 1 : () => snapshot;
    const options = { pilotHome: home, projectKey, config: defaultAlwaysOnConfig(), skipToolCreation: true,
      sessionCatalog: selected, sessionTranscriptReader: reader, alwaysOnStorageProvider: provider };
    const boundaries = [
      () => new AlwaysOnRuntime(options),
      () => createAlwaysOnRuntime(options),
      () => createStandaloneAlwaysOnControl({ ...options, agentGateway: gateway, sessionOverrides: new SessionConfigOverrides() }),
      () => createApplyHandler({ ...options, agentGateway: gateway, sessionOverrides: new SessionConfigOverrides() }),
    ];
    for (const [index, boundary] of boundaries.entries()) {
      assert.throws(boundary, `${kind} boundary ${index}`);
      assert.equal(effects, 0, `${kind} boundary ${index}`);
    }
  }
});

test('W4 opaque direct handler remains partial with no invented read-side producer', async () => {
  const catalog = { async list() { return []; } };
  const reader = { async read() { return { entries: [], diagnostics: [] }; }, async readUserPromptDigest() { return { prompts: [] }; } };
  let acquisitions = 0;
  const apply = createApplyHandler({ pilotHome: process.env.W5_ARTIFACT_ROOT!, agentGateway: gateway,
    sessionOverrides: new SessionConfigOverrides(), sessionCatalog: catalog, sessionTranscriptReader: reader,
    alwaysOnStorageProvider: { create() { acquisitions++; throw new Error('No admission'); } } });
  try {
    const snapshot = apply.getModuleAssemblySnapshot();
    assert.equal(snapshot.bindings.some(binding => binding.value === catalog || binding.value === reader), false);
    assert.equal(acquisitions, 0);
  } finally { await apply.stop(); }
});
