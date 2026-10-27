import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import test from 'node:test';
import { domainModuleAssembly, domainModuleAssemblySnapshot, type DomainModuleAssemblySnapshot } from '../../src/agent/runtime/DomainModuleAssembly.js';
import { bindNativeAutomationStorageAssembly, nativeAutomationStorageAssembly } from '../../src/always-on/runtime/NativeAutomationStorageAssembly.js';
import { NativePlanTodoRuntime, type NativePlanTodoRuntimeOptions } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { CronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const lifecycle = { activate: 'test selected producer', ready: 'already available', stopAccepting: 'original owner',
  drain: 'original owner', dispose: 'original owner', rollback: 'no acquisition' };
const producer = (moduleId: string, value: object, methods: string[], capabilities: string[] = []) =>
  nativeAutomationStorageAssembly({ moduleId, value, methods, capabilities, state: [], lifecycle });
const combine = (...snapshots: DomainModuleAssemblySnapshot[]): DomainModuleAssemblySnapshot => ({
  records: snapshots.flatMap(snapshot => snapshot.records), bindings: snapshots.flatMap(snapshot => snapshot.bindings),
});

test('W5 exact producer replacement retains all capability references and rejects incomplete producer methods', () => {
  const value = { read() {} }, consumer = { run() {} };
  const original = domainModuleAssembly({ moduleId: 'Consumer', implementation: consumer, scope: { kind: 'operation', id: 'caps' },
    methods: ['run'], dependencies: [{ port: 'Dependency', value, methods: ['read'] }], state: [], entities: [], lifecycle });
  const borrowed = original.find(record => record.contract === 'Dependency')!;
  const capability = { providerId: borrowed.instanceId, port: 'Dependency', capability: 'atomic' };
  const records = original.map(record => record === borrowed ? { ...record, provides: record.provides.map(port => ({ ...port, capabilities: ['atomic'] })) }
    : { ...record, requiredCapabilities: [capability], safetyCapabilities: [capability], optionalCapabilities: [{ ...capability, defaultBehavior: 'explicit fallback' }] });
  const snapshot = domainModuleAssemblySnapshot(records, consumer, [{ port: 'Dependency', value, methods: ['read'] }]);
  const selected = producer('Dependency', value, ['read'], ['atomic']), retained = selected.records[0]!;
  const bound = bindNativeAutomationStorageAssembly(snapshot, [selected]);
  assert.ok(bound.records.includes(retained));
  assert.equal(bound.bindings.find(binding => binding.record === retained)?.value, value);
  const current = bound.records.find(record => record.moduleId === 'Consumer')!;
  for (const reference of [...current.requires, ...current.requiredCapabilities, ...current.optionalCapabilities, ...current.safetyCapabilities]) {
    assert.equal(reference.providerId, retained.instanceId);
  }
  assert.equal(current.optionalCapabilities[0]!.defaultBehavior, 'explicit fallback');
  assert.throws(() => bindNativeAutomationStorageAssembly(snapshot, [producer('Dependency', value, [])]), /Exact Dependency producer/);
  assert.throws(() => bindNativeAutomationStorageAssembly(snapshot, [producer('Dependency', value, ['read'])]), /Missing required or safety capability/);
});

test('W5 native PlanTodo retains the exact selected writer and projection producer records', () => {
  const transcript = { recordSessionEvent() {} } as unknown as NativePlanTodoRuntimeOptions['transcript'];
  const projections = { snapshot() {} } as unknown as NativePlanTodoRuntimeOptions['projections'];
  const selected = combine(producer('AgentTranscriptWriter', transcript, ['recordSessionEvent']),
    producer('SessionProjectionDriver', projections, ['snapshot']));
  const runtime = new NativePlanTodoRuntime({ sessionId: 'producer-metadata', transcript, projections, moduleAssembly: selected });
  const snapshot = runtime.getModuleAssemblySnapshot();
  for (const binding of selected.bindings) {
    assert.ok(snapshot.records.includes(binding.record));
    assert.ok(snapshot.bindings.some(actual => actual.record === binding.record && actual.value === binding.value));
  }
  assert.equal(snapshot.records.some(record => record.owner.startsWith('borrowed;')), false);
  assert.equal(runtime.getModuleAssemblySnapshot(), snapshot);
});

test('W5 supplied invalid producer graphs refuse before Cron provider acquisition or migration', () => {
  let effects = 0;
  const provider = { create() { effects++; throw new Error('must not acquire'); }, async migrateLegacy() { effects++; },
    async listProjectKeys() { effects++; return []; }, async recordProjectKey() { effects++; } };
  const selected = producer('CronProjectStorageProvider', provider, ['create', 'migrateLegacy', 'listProjectKeys', 'recordProjectKey']);
  const original = selected.records[0]!;
  const dependency = { providerId: 'missing', port: original.moduleId, version: 'host-structural-1', methods: ['create'] };
  const invalid = [
    { ...original, requires: [dependency] },
    { ...original, requiredCapabilities: [{ providerId: original.instanceId, port: original.moduleId, capability: 'absent' }] },
    { ...original, requires: [{ ...dependency, providerId: original.instanceId }] },
  ];
  for (const record of invalid) assert.throws(() => new CronManager({ config: defaultCronConfig(), pilotHome: '/private/tmp/w5-unused',
    cronStorageProvider: provider, moduleAssembly: { records: [record], bindings: [{ value: provider, record }] } }));
  assert.throws(() => new CronManager({ config: defaultCronConfig(), pilotHome: '/private/tmp/w5-unused', cronStorageProvider: provider,
    moduleAssembly: combine(selected, { records: [{ ...original }], bindings: [] }) }), /Conflicting retained domain record/);
  assert.equal(effects, 0);
});

test('W5 Manager passes selected producer records through lazy Cron and AO project runtime construction', async () => {
  const pilotHome = await mkdtemp('/private/tmp/w5-producer-metadata-');
  const native = createNativeCronProjectStorageProvider();
  const provider = { create: native.create.bind(native), migrateLegacy: native.migrateLegacy.bind(native),
    listProjectKeys: native.listProjectKeys.bind(native), recordProjectKey: native.recordProjectKey.bind(native) };
  const selected = producer('CronProjectStorageProvider', provider, ['create', 'migrateLegacy', 'listProjectKeys', 'recordProjectKey']);
  const cron = new CronManager({ config: defaultCronConfig(), pilotHome, cronStorageProvider: provider, moduleAssembly: selected });
  const catalog = { async list() { return []; } }, reader = { async read() { return { entries: [], diagnostics: [] }; }, async readUserPromptDigest() { return { prompts: [] }; } };
  const readSide = combine(producer('SessionCatalogPort', catalog, ['list']), producer('SessionTranscriptReaderPort', reader, ['read', 'readUserPromptDigest']));
  const config = defaultAlwaysOnConfig();
  const projectKey = `${pilotHome}/project`;
  config.projects[projectKey] = { enabled: true };
  const ao = createAlwaysOnManager({ config, pilotHome, sessionCatalog: catalog, sessionTranscriptReader: reader, moduleAssembly: readSide });
  try {
    await cron.listTasks({ projectKey });
    const cronSnapshot = cron.getModuleAssemblySnapshot(), cronRecord = selected.records[0]!;
    assert.ok(cronSnapshot.records.includes(cronRecord));
    for (const id of ['CronManager', 'CronControlPort']) assert.ok(cronSnapshot.records.find(record => record.moduleId === id)!
      .requires.some(dependency => dependency.providerId === cronRecord.instanceId));
    const aoSnapshot = ao.getModuleAssemblySnapshot();
    for (const id of ['AlwaysOnManager', 'AlwaysOnControlPort']) for (const record of readSide.records) {
      assert.ok(aoSnapshot.records.includes(record));
      assert.ok(aoSnapshot.records.find(item => item.moduleId === id)!.requires.some(dependency => dependency.providerId === record.instanceId));
    }
  } finally { await Promise.all([cron.stop(), ao.stop()]); await rm(pilotHome, { recursive: true, force: true }); }
});

test('W5 standalone native fallback retains original producers and its cached admission drain', async () => {
  const pilotHome = await mkdtemp('/private/tmp/w5-fallback-metadata-');
  const catalog = { async list() { return []; } }, reader = { async read() { return { entries: [], diagnostics: [] }; },
    async readUserPromptDigest() { return { prompts: [] }; } };
  const gateway = { async *submitTurn() { assert.fail('No turn for missing cycle'); },
    async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No session'); } };
  const selected = combine(producer('SessionCatalogPort', catalog, ['list']),
    producer('SessionTranscriptReaderPort', reader, ['read', 'readUserPromptDigest']),
    producer('AlwaysOnAgentGatewayPort', gateway, ['submitTurn', 'abortTurn', 'closeSession']));
  const control = createStandaloneAlwaysOnControl({ pilotHome, agentGateway: gateway,
    sessionOverrides: new SessionConfigOverrides(), sessionCatalog: catalog, sessionTranscriptReader: reader, moduleAssembly: selected });
  try {
    const before = control.getModuleAssemblySnapshot();
    const original = before.bindings.find(binding => binding.value === control)!.record;
    for (const record of selected.records) assert.ok(before.records.includes(record));
    const result = await control.applyCycle({ projectKey: `${pilotHome}/project`, projectName: 'metadata', workCycleId: 'missing' });
    assert.equal(result.error?.code, 'cycle_not_found');
    const after = control.getModuleAssemblySnapshot();
    assert.ok(after.records.includes(original));
    assert.ok(after.records.length > before.records.length);
    assert.equal(before.records.some(record => record.moduleId === 'WorkCycleStore'), false);
    const stop = control.stop();
    assert.equal(control.stop(), stop);
    await stop;
    await assert.rejects(control.applyCycle({ projectKey: `${pilotHome}/project`, projectName: 'metadata', workCycleId: 'missing' }), /draining or stopped/);
  } finally { await control.stop(); await rm(pilotHome, { recursive: true, force: true }); }
});
