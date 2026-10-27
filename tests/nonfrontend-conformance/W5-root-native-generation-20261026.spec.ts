import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test('W5 actual native automation root joins startup stop and restores exact owner graph after failed replacement', { timeout: 30000 }, async () => {
  const root = process.env.W5_ARTIFACT_ROOT!;
  const pilotHome = join(root, 'pilot-home'), project = join(root, 'project');
  await mkdir(pilotHome, { recursive: true });
  await mkdir(project, { recursive: true });
  const configPath = join(pilotHome, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const entered = deferred(), release = deferred(), native = createNativeCronProjectStorageProvider();
  let migrations = 0, failNext = false;
  const failure = new Error('original native candidate migration refused');
  const cron = defaultCronConfig();
  const automation = new ProjectAutomationBundle({ config: { cron }, pilotHome,
    cronLogger: { info() {}, warn() {} }, cronStorageProvider: { ...native, async migrateLegacy(input) {
      migrations++;
      if (migrations === 1) { entered.resolve(); await release.promise; }
      if (failNext) { failNext = false; throw failure; }
      await native.migrateLegacy(input);
    } } });
  const model = new ChainModel(async function* () { assert.fail('No model during native lifecycle'); });
  const local = createLocalGateway({ projectRoot: project, fallbackProjectRoot: project, pilotHome,
    ...automation.getInitialGatewayOptions(),
    env: { ...process.env, PILOT_HOME: pilotHome, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  const generation = () => local.getModuleAssemblySnapshot().bindings.find(binding => binding.value === automation)!.record;
  const manager = () => local.getModuleAssemblySnapshot().bindings.find(binding => binding.record.moduleId === 'CronManager')!;
  try {
    await local.ready;
    const rootAssembly = local.getRootModuleAssemblySnapshot();
    automation.attach({ agentGateway: local.gateway, moduleAssembly: rootAssembly, updateSubsystems: local.updateSubsystems });
    const firstRecord = generation(), firstManager = manager();
    const start = automation.start();
    await entered.promise;
    let stopped = false;
    const stop = automation.stop();
    void stop.then(() => { stopped = true; });
    await Promise.resolve(); await Promise.resolve();
    assert.equal(stopped, false);
    assert.equal(generation(), firstRecord);
    await assert.rejects(automation.reload({ config: { cron }, cronChanged: true, alwaysOnChanged: false }), /stopping/);
    release.resolve();
    assert.deepEqual(await start, { alwaysOn: false, cron: true });
    await stop;
    await assert.rejects((firstManager.value as { start(): Promise<void> }).start(), /draining/);
    await automation.start();
    const restartedRecord = generation(), restartedManager = manager();
    assert.notEqual(restartedRecord.instanceId, firstRecord.instanceId);
    assert.notEqual(restartedManager.value, firstManager.value);
    failNext = true;
    await assert.rejects(automation.reload({ config: { cron: { ...cron, timezone: 'Asia/Shanghai' } },
      cronChanged: true, alwaysOnChanged: false }), error => {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.cause, failure);
      assert.match(error.message, /previous generation was restored/);
      return true;
    });
    const restoredRecord = generation(), restoredManager = manager();
    assert.notEqual(restoredRecord.instanceId, restartedRecord.instanceId);
    assert.notEqual(restoredManager.value, restartedManager.value);
    assert.equal((restoredManager.value as { config: { timezone: string } }).config.timezone, 'UTC');
    await assert.rejects((restartedManager.value as { start(): Promise<void> }).start(), /draining/);
    assert.deepEqual(await (restoredManager.value as { listTasks(input: { projectKey: string }): Promise<unknown> }).listTasks({ projectKey: project }), { tasks: [] });
    const snapshot = local.getModuleAssemblySnapshot();
    const runtime = snapshot.bindings.find(binding => binding.record.moduleId === 'CronControlPort')!;
    assert.ok(runtime);
    const facade = rootAssembly.bindings.find(binding => binding.value === local.gateway)!.record;
    assert.ok(snapshot.records.includes(facade));
    assert.ok(snapshot.records.some(record => record.moduleId === 'CronAgentGatewayBinding'
      && record.requires.some(dependency => dependency.providerId === facade.instanceId)));
    assert.equal(generation(), restoredRecord);
    assert.equal(migrations, 4);
    assert.equal(model.requests.length, 0);
    await automation.stop();
    await assert.rejects((restoredManager.value as { listTasks(input: { projectKey: string }): Promise<unknown> }).listTasks({ projectKey: project }), /draining/);
    await writeFile(join(root, 'observations.json'), JSON.stringify({ migrations, modelRequests: model.requests.length,
      generations: [firstRecord, restartedRecord, restoredRecord], restoredSnapshot: snapshot.records,
      stopWaitedForOriginalStartup: true, failureIdentityRetained: true, stoppedManagersRefuse: true,
      actualGatewayFacadeRetained: true, boundary: 'Native Manager/storage/migration and original automation lifecycle;held provider migration and one injected refusal;no tasks/model/process crash/full producer graph' }, null, 2));
    if (process.env.W5_REQUIRE_LAZY_GRAPH === '1') {
      const reachable = new Set<string>();
      const visit = (id: string) => {
        if (reachable.has(id)) return;
        reachable.add(id);
        for (const dependency of snapshot.records.find(record => record.instanceId === id)?.requires ?? []) visit(dependency.providerId);
      };
      visit(restoredRecord.instanceId);
      assert.ok(reachable.has(runtime.record.instanceId), 'Selected lazy Cron Runtime must be connected to its actual automation owner dependency graph');
    }
  } finally {
    release.resolve();
    try { await automation.stop(); } finally { await local.dispose(); }
  }
});
