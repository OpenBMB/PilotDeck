import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const gate = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};
const gateway = {
  async *submitTurn() { assert.fail('No accepted cycle may dispatch'); },
  async abortTurn() { assert.fail('No active turn'); },
  async closeSession() { assert.fail('No session'); },
};

for (const standalone of [false, true]) test(`W4 ${standalone ? 'standalone' : 'enabled'} stop retains admitted rejection while original scheduler stop is held`, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'drain-window-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const native = createNativeAlwaysOnProjectStorageProvider();
  const storage = native.create({ pilotHome: home, projectKey });
  const readEntered = gate(), readRelease = gate(), stopEntered = gate(), stopRelease = gate();
  const refusal = new Error('original admitted read fails before scheduler finishes');
  let reads = 0;
  storage.cycleStore.getRecord = async () => { reads++; readEntered.resolve(); await readRelease.promise; throw refusal; };
  const originalStop = DiscoveryScheduler.prototype.stop;
  DiscoveryScheduler.prototype.stop = async function () { stopEntered.resolve(); await stopRelease.promise; return originalStop.call(this); };
  const config = defaultAlwaysOnConfig(); config.projects = { [projectKey]: { enabled: true } };
  const options = { pilotHome: home, config, alwaysOnStorageProvider: { create: () => storage } };
  const manager = standalone ? undefined : createAlwaysOnManager(options);
  manager?.bindAgentGateway(gateway);
  const control = manager ?? createStandaloneAlwaysOnControl({ ...options, agentGateway: gateway, sessionOverrides: new SessionConfigOverrides() });
  let operation: Promise<unknown> | undefined, stopping: Promise<void> | undefined;
  try {
    operation = control.applyCycle({ projectKey, projectName: 'original', workCycleId: 'missing' });
    const rejected = assert.rejects(operation, error => error === refusal);
    await readEntered.promise;
    const before = control.getModuleAssemblySnapshot();
    stopping = control.stop(); assert.equal(control.stop(), stopping);
    const settlement = stopping.then(() => ({ ok: true as const }), error => ({ ok: false as const, error }));
    await stopEntered.promise;
    readRelease.resolve(); await rejected;
    await new Promise<void>(done => setImmediate(done));
    stopRelease.resolve(); const outcome = await settlement;
    const after = control.getModuleAssemblySnapshot();
    const stores = [storage.stateStore, storage.planStore, storage.cycleStore, storage.reportStore, storage.eventStore];
    const retained = stores.map(value => after.bindings.some(binding => binding.value === value && before.bindings.some(old => old.value === value && old.record === binding.record)));
    await writeFile(join(home, 'observations.json'), JSON.stringify({ standalone, reads, stopResolved: outcome.ok, retained }));
    assert.equal(outcome.ok, false, 'Stop must retain the rejection of work admitted before its cutoff even while waiting for scheduler drain');
    if (!outcome.ok) assert.ok(outcome.error instanceof AggregateError && outcome.error.errors.includes(refusal));
    assert.deepEqual(retained, [true, true, true, true, true]);
    assert.equal(reads, 1); assert.equal(control.stop(), stopping);
  } finally {
    readRelease.resolve(); stopRelease.resolve();
    await Promise.allSettled([operation, stopping].filter((p): p is Promise<unknown> => !!p));
    DiscoveryScheduler.prototype.stop = originalStop;
  }
});

test('W4 apply-only never starts original discovery scheduler and preserves original refusal mapping', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'no-schedule-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const config = defaultAlwaysOnConfig(); config.projects = { [projectKey]: { enabled: true } };
  let starts = 0, acquisitions = 0;
  const start = DiscoveryScheduler.prototype.start;
  DiscoveryScheduler.prototype.start = function () { starts++; return Promise.reject(new Error('Apply-only must never start scheduling')); };
  const native = createNativeAlwaysOnProjectStorageProvider();
  const provider = { create(input: Parameters<typeof native.create>[0]) { acquisitions++; return native.create(input); } };
  const manager = createAlwaysOnManager({ pilotHome: home, config, applyOnly: true, skipToolCreation: true, alwaysOnStorageProvider: provider });
  manager.bindAgentGateway(gateway);
  const control = createStandaloneAlwaysOnControl({ pilotHome: home, alwaysOnConfig: config, alwaysOnStorageProvider: provider, agentGateway: gateway, sessionOverrides: new SessionConfigOverrides() });
  try {
    await manager.start(); assert.equal(acquisitions, 0);
    const input = { projectKey, projectName: 'original', workCycleId: 'missing' };
    assert.equal((await manager.applyCycle(input)).error?.code, 'cycle_not_found');
    assert.equal((await control.applyCycle(input)).error?.code, 'cycle_not_found');
    assert.equal((await control.abortRun({ projectKey, sessionKey: 'none' })).error?.code, 'not_configured');
    assert.equal((await control.rerunPlan({ projectKey, planId: 'none' })).error?.code, 'not_configured');
    await manager.stop(); await control.stop();
    assert.equal((await manager.applyCycle(input)).error?.code, 'not_ready');
    await assert.rejects(control.applyCycle(input), /draining or stopped/);
    assert.equal(starts, 0); assert.equal(acquisitions, 2);
  } finally {
    await Promise.allSettled([manager.stop(), control.stop()]);
    DiscoveryScheduler.prototype.start = start;
  }
});
