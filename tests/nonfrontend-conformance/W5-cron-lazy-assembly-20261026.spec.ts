import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { CronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

test('W5 lazy native Cron validates exact facade before registration and retains runtime bindings', { timeout: 30000 }, async () => {
  const root = process.env.W5_ARTIFACT_ROOT!;
  assert.ok(root);
  const pilotHome = join(root, 'pilot-home'), project = join(root, 'project');
  await mkdir(pilotHome, { recursive: true });
  await mkdir(project, { recursive: true });
  const config = join(pilotHome, 'pilotdeck.yaml');
  await writeFile(config, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const model = new ChainModel(async function* () { assert.fail('No model during Cron assembly'); });
  const local = createLocalGateway({ projectRoot: project, fallbackProjectRoot: project, pilotHome,
    env: { ...process.env, PILOT_HOME: pilotHome, PILOTDECK_CONFIG_PATH: config, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title generation'); } }) });
  const native = createNativeCronProjectStorageProvider();
  const calls = { create: 0, register: 0, reads: 0 };
  const manager = new CronManager({ config: defaultCronConfig(), pilotHome,
    logger: { info() {}, warn() {} }, cronStorageProvider: {
      ...native,
      create(input) {
        calls.create++;
        const storage = native.create(input), listTasks = storage.taskStore.listTasks.bind(storage.taskStore);
        storage.taskStore.listTasks = calls.create === 1 ? undefined as never
          : (...args) => { calls.reads++; return listTasks(...args); };
        return storage;
      },
      async recordProjectKey(input) { calls.register++; await native.recordProjectKey(input); },
    } });
  try {
    await local.ready;
    const rootAssembly = local.getRootModuleAssemblySnapshot();
    manager.bindAgentGateway(local.gateway, { moduleAssembly: rootAssembly });
    await manager.start();
    assert.deepEqual(calls, { create: 0, register: 0, reads: 0 });
    const facade = rootAssembly.bindings.find(binding => binding.value === local.gateway)!.record;
    await assert.rejects(manager.listTasks({ projectKey: project }), /CronTaskStorePort requires method listTasks/);
    assert.deepEqual(calls, { create: 1, register: 0, reads: 0 });
    assert.deepEqual(await manager.listTasks({ projectKey: project }), { tasks: [] });
    assert.equal(calls.create, 2);
    assert.equal(calls.register, 1);
    assert.ok(calls.reads > 1, 'native startup and public list both read the selected store');
    const snapshot = manager.getModuleAssemblySnapshot();
    const runtime = snapshot.bindings.find(binding => binding.record.moduleId === 'CronControlPort')!;
    assert.ok(runtime);
    assert.equal(runtime.value.constructor.name, 'CronRuntime');
    assert.ok(snapshot.records.includes(facade));
    const gatewayBinding = snapshot.bindings.find(binding => binding.record.moduleId === 'CronAgentGatewayBinding')!;
    assert.equal(gatewayBinding.value, runtime.value);
    assert.ok(gatewayBinding.record.requires.some(dependency => dependency.providerId === facade.instanceId
      && dependency.port === 'CronAgentGatewayPort'));
    const again = manager.getModuleAssemblySnapshot();
    for (const binding of snapshot.bindings) {
      assert.equal(again.bindings.find(next => next.record.instanceId === binding.record.instanceId)!.record, binding.record);
      assert.equal(again.bindings.find(next => next.record === binding.record)!.value, binding.value);
    }
    assert.equal(model.requests.length, 0);
    await writeFile(join(root, 'observations.json'), JSON.stringify({ calls, records: snapshot.records,
      runtimeImplementation: runtime.value.constructor.name, exactFacadeRetained: true, negativeRegistered: 0,
      negativeStoreReads: 0, modelRequests: model.requests.length,
      boundary: 'Actual local Gateway/native Manager/lazy Runtime;first selected store missing required method;provider counters;no task execution or process restart' }, null, 2));
  } finally {
    try { await manager.stop(); } finally { await local.dispose(); }
  }
});
