import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRuntime, createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { createProjectSessionReadSideBundle } from '../../src/session/history/ProjectSessionReadSideBundle.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { DomainModuleAssemblySnapshot } from '../../src/agent/runtime/DomainModuleAssembly.js';

const gateway = { async *submitTurn() { assert.fail('No model'); }, async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No close'); } };
function exactReadSide(snapshot: DomainModuleAssemblySnapshot) {
  for (const port of ['SessionCatalogPort', 'SessionTranscriptReaderPort']) {
    const selected = snapshot.bindings.filter(binding => binding.record.provides.some(item => item.port === port));
    assert.equal(selected.length, 1); const binding = selected[0]!;
    assert.equal(binding.record.owner.startsWith('borrowed;'), false);
    const original = (binding.value as { getModuleAssemblySnapshot(): DomainModuleAssemblySnapshot }).getModuleAssemblySnapshot();
    assert.ok(original.bindings.some(item => item.value === binding.value && item.record === binding.record));
    const control = snapshot.bindings.find(item => item.record.moduleId === 'AlwaysOnControlPort')!;
    assert.ok(control.record.requires.some(edge => edge.providerId === binding.record.instanceId));
  }
}

test('W5 native AO factory and standalone defaults retain actual read-side records without explicit assembly', async () => {
  const pilotHome = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'default-read-side-')), projectKey = join(pilotHome, 'project'); await mkdir(projectKey);
  const runtime = createAlwaysOnRuntime({ pilotHome, projectKey, config: defaultAlwaysOnConfig(), skipToolCreation: true });
  const standalone = createStandaloneAlwaysOnControl({ pilotHome, sessionOverrides: new SessionConfigOverrides(), agentGateway: gateway });
  try { exactReadSide(runtime.getModuleAssemblySnapshot()); exactReadSide(standalone.getModuleAssemblySnapshot()); }
  finally { await runtime.stop(); await standalone.stop(); }
});

test('W5 direct AO constructor retains selected original reader/catalog records and validates before acquisition', async () => {
  const readSide = createProjectSessionReadSideBundle(), original = readSide.getModuleAssemblySnapshot();
  let acquisitions = 0; const native = createNativeAlwaysOnProjectStorageProvider();
  const options = { pilotHome: process.env.W5_ARTIFACT_ROOT!, projectKey: '/private/tmp/w5-selected-read-side', config: defaultAlwaysOnConfig(),
    sessionCatalog: readSide.catalog, sessionTranscriptReader: readSide.transcriptReader, skipToolCreation: true,
    alwaysOnStorageProvider: { create(input: Parameters<typeof native.create>[0]) { acquisitions++; return native.create(input); } } };
  const runtime = new AlwaysOnRuntime(options);
  try {
    exactReadSide(runtime.getModuleAssemblySnapshot()); assert.equal(acquisitions, 1);
    for (const binding of original.bindings) assert.ok(runtime.getModuleAssemblySnapshot().bindings.some(item => item.value === binding.value && item.record === binding.record));
  } finally { await runtime.stop(); }
  acquisitions = 0;
  const catalog = Object.assign({ async list() { assert.fail('No catalog read'); return []; } }, { getModuleAssemblySnapshot: () => original });
  const reader = Object.assign({ async read() { assert.fail('No transcript read'); return { entries: [], diagnostics: [] }; }, async readUserPromptDigest() { return { prompts: [] }; } },
    { getModuleAssemblySnapshot: () => ({ records: [], bindings: [] }) });
  for (const selected of [{ sessionCatalog: catalog }, { sessionTranscriptReader: reader }]) {
    assert.throws(() => new AlwaysOnRuntime({ ...options, ...selected }), /Exact selected .* producer binding/);
    assert.throws(() => createAlwaysOnRuntime({ ...options, ...selected }), /Exact selected .* producer binding/);
    assert.throws(() => createStandaloneAlwaysOnControl({ ...options, ...selected, agentGateway: gateway, sessionOverrides: new SessionConfigOverrides() }), /Exact selected .* producer binding/);
    assert.equal(acquisitions, 0);
  }
});

test('W5 opaque selected AO read-side remains borrowed and partial', async () => {
  const runtime = createAlwaysOnRuntime({ pilotHome: process.env.W5_ARTIFACT_ROOT!, projectKey: '/private/tmp/w5-opaque-read-side', config: defaultAlwaysOnConfig(), skipToolCreation: true,
    sessionCatalog: { async list() { return []; } }, sessionTranscriptReader: { async read() { return { entries: [], diagnostics: [] }; }, async readUserPromptDigest() { return { prompts: [] }; } } });
  try { for (const port of ['SessionCatalogPort', 'SessionTranscriptReaderPort']) {
    const binding = runtime.getModuleAssemblySnapshot().bindings.find(item => item.record.contract === port)!;
    assert.ok(binding.record.owner.startsWith('borrowed;')); assert.equal(binding.record.observation.tracking, 'incomplete');
  } } finally { await runtime.stop(); }
});
