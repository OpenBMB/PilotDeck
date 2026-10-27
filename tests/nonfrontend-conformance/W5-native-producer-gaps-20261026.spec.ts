import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronManager } from '../../src/cron/runtime/CronManager.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider, type AlwaysOnProjectStorage } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { createProjectSessionReadSideBundle } from '../../src/session/history/ProjectSessionReadSideBundle.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { SessionPlanTodoBundle } from '../../src/cli/SessionPlanTodoBundle.js';

test('W5 native Cron store must have its original producer binding rather than only a borrowed consumer declaration', async () => {
  const pilotHome = join(process.env.W5_ARTIFACT_ROOT!, 'cron'), projectKey = join(pilotHome, 'project');
  await mkdir(projectKey, { recursive: true });
  const manager = new CronManager({ config: defaultCronConfig(), pilotHome, logger: { info() {}, warn() {} } });
  try {
    await manager.listTasks({ projectKey });
    const snapshot = manager.getModuleAssemblySnapshot();
    const store = snapshot.bindings.find(binding => binding.record.contract === 'CronTaskStorePort')!;
    assert.ok(store);
    const producers = snapshot.bindings.filter(binding => binding.value === store.value && !binding.record.owner.startsWith('borrowed;'));
    await writeFile(join(process.env.W5_ARTIFACT_ROOT!, 'cron-producer-gap.json'), JSON.stringify({ records: snapshot.records,
      storeImplementation: store.value.constructor.name, producerRecords: producers.map(binding => binding.record),
      boundary: 'Native Manager lazy store selection/public list;no scheduler/Gateway/task execution' }, null, 2));
    assert.ok(producers.length > 0, 'Native CronTaskStore producer identity/state/lock lifecycle must be represented by its actual owner');
    const again = manager.getModuleAssemblySnapshot();
    assert.equal(again.bindings.find(binding => binding.value === store.value && binding.record === producers[0]!.record)?.record, producers[0]!.record);
    assert.ok(producers[0]!.record.provides.some(port => port.capabilities.includes('withTaskExecutionLock')));
    const directStore = createNativeCronProjectStorageProvider().create({ pilotHome, projectKey }).taskStore;
    const direct = new CronRuntime({ config: defaultCronConfig(), pilotHome, projectKey, store: directStore });
    try {
      const selected = direct.getModuleAssemblySnapshot();
      assert.equal(selected.bindings.some(binding => binding.record.contract === 'CronProjectStorageProvider'), false,
        'direct store injection must not claim an unused native provider');
      assert.ok(selected.bindings.some(binding => binding.value === directStore && binding.record.owner.startsWith('borrowed;')));
    } finally { await direct.stop(); }
  } finally { await manager.stop(); }
});

test('W5 native Always-On storage and shared read-side objects must retain producer bindings', async () => {
  const pilotHome = join(process.env.W5_ARTIFACT_ROOT!, 'ao'), projectKey = join(pilotHome, 'project');
  await mkdir(projectKey, { recursive: true });
  const native = createNativeAlwaysOnProjectStorageProvider(), readSide = createProjectSessionReadSideBundle();
  let storage!: AlwaysOnProjectStorage;
  const runtime = createAlwaysOnRuntime({ pilotHome, projectKey, config: defaultAlwaysOnConfig(),
    sessionCatalog: readSide.catalog, sessionTranscriptReader: readSide.transcriptReader,
    alwaysOnStorageProvider: { create(input) { return storage = native.create(input); } }, logger: { info() {}, warn() {} } });
  try {
    const snapshot = runtime.getModuleAssemblySnapshot();
    const values = { stateStore: storage.stateStore, planStore: storage.planStore, cycleStore: storage.cycleStore,
      reportStore: storage.reportStore, eventStore: storage.eventStore, catalog: readSide.catalog, reader: readSide.transcriptReader };
    const missing = Object.entries(values).filter(([, value]) => !snapshot.bindings.some(binding => binding.value === value
      && !binding.record.owner.startsWith('borrowed;'))).map(([name]) => name);
    await writeFile(join(process.env.W5_ARTIFACT_ROOT!, 'ao-producer-gap.json'), JSON.stringify({ records: snapshot.records, missing,
      bindings: Object.fromEntries(Object.entries(values).map(([name, value]) => [name,
        snapshot.bindings.filter(binding => binding.value === value).map(binding => ({ id: binding.record.instanceId, owner: binding.record.owner }))])),
      boundary: 'Native provider creation/exact captured selected stores/shared actual read-side;no runtime start or producer replay' }, null, 2));
    assert.deepEqual(process.env.W5_NATIVE_STORAGE_ONLY === '1' ? missing.filter(name => name !== 'catalog' && name !== 'reader') : missing,
      [], 'Actual native stores and read-side need original producer records and resource ownership');
    const runtimeRecord = snapshot.bindings.find(binding => binding.value === runtime)!.record;
    for (const value of [storage.stateStore, storage.planStore, storage.cycleStore, storage.reportStore, storage.eventStore]) {
      const producer = snapshot.bindings.find(binding => binding.value === value && !binding.record.owner.startsWith('borrowed;'))!;
      assert.ok(runtimeRecord.requires.some(dependency => dependency.providerId === producer.record.instanceId));
      assert.ok(runtime.getModuleAssemblySnapshot().records.includes(producer.record));
    }
  } finally { await runtime.stop(); }
});

test('W5 native PlanTodo borrowed writer/projection must connect to original session storage producer records', { skip: process.env.W5_NATIVE_STORAGE_ONLY === '1' }, async () => {
  const pilotHome = join(process.env.W5_ARTIFACT_ROOT!, 'session'), projectRoot = join(pilotHome, 'project'), sessionId = 'producer-gap-session';
  await mkdir(projectRoot, { recursive: true });
  const storage = createAgentProjectSessionStorage({ pilotHome, projectRoot, sessionId });
  try {
    await storage.restore();
    const planTodo = new SessionPlanTodoBundle({ sessionKey: sessionId, projectRoot, storage,
      planStorage: { ensureDirectory() {}, readText() { return ''; } } }).compose();
    const snapshot = planTodo.moduleAssembly;
    const native = snapshot.bindings.find(binding => binding.value === planTodo.planTodoManager)!;
    const missing = [['writer', storage.transcript], ['projection', storage.projections]].filter(([, value]) =>
      !snapshot.bindings.some(binding => binding.value === value && !binding.record.owner.startsWith('borrowed;'))).map(([name]) => name);
    const storageRecords = storage.moduleAssemblyRecords ?? [];
    await writeFile(join(process.env.W5_ARTIFACT_ROOT!, 'session-producer-gap.json'), JSON.stringify({ storageRecords,
      planTodoRecords: snapshot.records, planTodoRequires: native.record.requires, missing,
      originalStorageRecordsRetained: storageRecords.every(record => snapshot.records.includes(record)),
      boundary: 'Actual native session storage restored;original writer/projection passed to actual SessionPlanTodoBundle;no mutation/model' }, null, 2));
    assert.deepEqual(missing, [], 'Session writer/projection producer identities must link native PlanTodo to original durable storage owner');
  } finally { await storage.dispose(); }
});
