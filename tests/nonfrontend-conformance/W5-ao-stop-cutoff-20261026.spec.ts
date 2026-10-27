import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const gate = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};

for (const standalone of [false, true]) test(`W5 ${standalone ? 'standalone' : 'enabled'} failed scheduler still joins admitted read and rejected event cleanup`, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'stop-cutoff-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const readEntered = gate(), readRelease = gate(), stopEntered = gate(), stopRelease = gate();
  const eventsEntered = gate(), eventsRelease = gate();
  const schedulerError = new Error('original scheduler shutdown refused');
  const readError = standalone ? undefined : new Error('original admitted read refused');
  const eventError = new Error('original event cleanup refused');
  let reads = 0, stops = 0, drains = 0, settled = false;
  storage.cycleStore.getRecord = async () => {
    reads++; readEntered.resolve(); await readRelease.promise; throw readError;
  };
  const originalStop = DiscoveryScheduler.prototype.stop, originalDrain = DiscoveryFire.prototype.drainEvents;
  DiscoveryScheduler.prototype.stop = async function () {
    stops++; stopEntered.resolve(); await stopRelease.promise;
    await originalStop.call(this); throw schedulerError;
  };
  DiscoveryFire.prototype.drainEvents = async function () {
    drains++; eventsEntered.resolve(); await eventsRelease.promise;
    await originalDrain.call(this); throw eventError;
  };
  const config = defaultAlwaysOnConfig(); config.projects = { [projectKey]: { enabled: true } };
  const options = { pilotHome: home, config, alwaysOnStorageProvider: { create: () => storage } };
  const gateway = {
    async *submitTurn() { assert.fail('Refused cycle cannot dispatch'); },
    async abortTurn() { assert.fail('No accepted turn'); },
    async closeSession() { assert.fail('No session'); },
  };
  const manager = standalone ? undefined : createAlwaysOnManager(options);
  manager?.bindAgentGateway(gateway);
  const control = manager ?? createStandaloneAlwaysOnControl({ ...options, agentGateway: gateway, sessionOverrides: new SessionConfigOverrides() });
  let operation: Promise<unknown> | undefined, stopping: Promise<void> | undefined;
  try {
    operation = control.applyCycle({ projectKey, projectName: 'original', workCycleId: 'missing' });
    const readRefused = assert.rejects(operation, error => error === readError);
    await readEntered.promise;
    const before = control.getModuleAssemblySnapshot();
    stopping = control.stop(); assert.equal(control.stop(), stopping);
    const outcome = stopping.then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
    await stopEntered.promise; stopRelease.resolve();
    await new Promise<void>(done => setImmediate(done));
    assert.equal(settled, false); assert.equal(drains, 0);
    readRelease.resolve(); await readRefused; await eventsEntered.promise;
    assert.equal(settled, false);
    eventsRelease.resolve(); const error = await outcome;
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [schedulerError, readError, eventError]);
    const after = control.getModuleAssemblySnapshot();
    const stores = [storage.stateStore, storage.planStore, storage.cycleStore, storage.reportStore, storage.eventStore];
    for (const value of stores) assert.ok(after.bindings.some(binding => binding.value === value
      && before.bindings.some(old => old.value === value && old.record === binding.record)));
    const late = control.applyCycle({ projectKey, projectName: 'late', workCycleId: 'missing' });
    if (standalone) await assert.rejects(late, /draining or stopped/);
    else assert.equal((await late).error?.code, 'not_ready');
    assert.equal(control.stop(), stopping);
    assert.deepEqual({ reads, stops, drains }, { reads: 1, stops: 1, drains: 1 });
    await writeFile(join(home, 'observations.json'), JSON.stringify({ standalone, reads, stops, drains,
      retainedStores: 5, stopRejected: true, originalReasons: true, undefinedReadReason: readError === undefined, replay: false }));
  } finally {
    readRelease.resolve(); stopRelease.resolve(); eventsRelease.resolve();
    await Promise.allSettled([operation, stopping].filter((p): p is Promise<unknown> => !!p));
    DiscoveryScheduler.prototype.stop = originalStop; DiscoveryFire.prototype.drainEvents = originalDrain;
  }
});
