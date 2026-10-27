import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { AlwaysOnRuntime, createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

test('W5 standalone apply delegates original runtime policy and lifecycle rather than recreating them', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'one-owner-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const apply = AlwaysOnRuntime.prototype.applyCycle, stop = AlwaysOnRuntime.prototype.stop;
  const refusal = new Error('original domain policy refused'), receivers: AlwaysOnRuntime[] = [];
  let stops = 0, creates = 0;
  AlwaysOnRuntime.prototype.applyCycle = function () { receivers.push(this); return Promise.reject(refusal); };
  AlwaysOnRuntime.prototype.stop = function () { stops++; assert.equal(this, receivers[0]); return stop.call(this); };
  const native = createNativeAlwaysOnProjectStorageProvider();
  let control: ReturnType<typeof createStandaloneAlwaysOnControl> | undefined;
  try {
  control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: new SessionConfigOverrides(),
    alwaysOnStorageProvider: { create(input) { creates++; return native.create(input); } },
    agentGateway: { async *submitTurn() { assert.fail('Original policy refused'); }, async abortTurn() {}, async closeSession() {} } });
    await assert.rejects(control.applyCycle({ projectKey, projectName: 'one', workCycleId: 'missing' }), error => error === refusal);
    await assert.rejects(control.applyCycle({ projectKey: join(projectKey, '.'), projectName: 'two', workCycleId: 'missing' }), error => error === refusal);
    assert.equal(receivers.length, 2); assert.equal(receivers[0], receivers[1]); assert.equal(creates, 1);
    const stopping = control.stop(); assert.equal(control.stop(), stopping); await stopping; assert.equal(stops, 1);
    await assert.rejects(control.applyCycle({ projectKey, projectName: 'late', workCycleId: 'missing' }), /draining or stopped/);
    assert.equal(receivers.length, 2);
    await writeFile(join(home, 'observations.json'), JSON.stringify({ originalRefusal: true, sameRuntimeReceiver: true, creates, stops, calls: receivers.length }));
  } finally { AlwaysOnRuntime.prototype.applyCycle = apply; AlwaysOnRuntime.prototype.stop = stop; await control?.stop(); }
});

for (const standalone of [false, true]) test(`W5 ${standalone ? 'standalone' : 'enabled'} original owner refuses missing workspace before plan read or effects`, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'workspace-policy-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const native = createNativeAlwaysOnProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: '', metadata: {} }, 'seed', 'cycle', new Date());
  let planReads = 0;
  storage.planStore.readIndex = async () => { planReads++; throw new Error('must refuse before plan lookup'); };
  const gateway = { async *submitTurn() { assert.fail('Invalid workspace cannot dispatch'); }, async abortTurn() {}, async closeSession() {} };
  const options = { pilotHome: home, sessionOverrides: new SessionConfigOverrides(), alwaysOnStorageProvider: { create: () => storage } };
  const runtime = standalone ? undefined : createAlwaysOnRuntime({ ...options, projectKey, config: defaultAlwaysOnConfig(), skipToolCreation: true });
  runtime?.bindAgentGateway(gateway);
  const control = runtime ?? createStandaloneAlwaysOnControl({ ...options, agentGateway: gateway });
  try {
    const result = await control.applyCycle({ projectKey, projectName: 'invalid', workCycleId: 'cycle' });
    assert.equal(result.error?.code, 'missing_workspace'); assert.equal(planReads, 0);
    await writeFile(join(home, 'observations.json'), JSON.stringify({ standalone, result, planReads, dispatches: 0 }));
  } finally { await control.stop(); }
});

for (const standalone of [false, true]) test(`W5 ${standalone ? 'standalone' : 'enabled'} original drain retains refusal and resources without replay`, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'drain-policy-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const native = createNativeAlwaysOnProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey });
  let enter!: () => void, release!: () => void, reads = 0;
  const entered = new Promise<void>(done => { enter = done; }), held = new Promise<void>(done => { release = done; });
  const refusal = new Error('original selected cycle read refused');
  storage.cycleStore.getRecord = async () => { reads++; enter(); await held; throw refusal; };
  const gateway = { async *submitTurn() { assert.fail('No cycle means no dispatch'); }, async abortTurn() {}, async closeSession() {} };
  const options = { pilotHome: home, sessionOverrides: new SessionConfigOverrides(), alwaysOnStorageProvider: { create: () => storage } };
  const runtime = standalone ? undefined : createAlwaysOnRuntime({ ...options, projectKey, config: defaultAlwaysOnConfig(), skipToolCreation: true });
  runtime?.bindAgentGateway(gateway);
  const control = runtime ?? createStandaloneAlwaysOnControl({ ...options, agentGateway: gateway });
  const operation = control.applyCycle({ projectKey, projectName: 'refused', workCycleId: 'cycle' });
  const rejected = assert.rejects(operation, error => error === refusal);
  await entered;
  let settled = false;
  const stopping = control.stop(); assert.equal(control.stop(), stopping);
  const failed = assert.rejects(stopping, error => error instanceof AggregateError && error.errors.includes(refusal));
  void stopping.then(() => { settled = true; }, () => { settled = true; });
  try {
    await new Promise<void>(done => setImmediate(done)); assert.equal(settled, false);
    release(); await rejected; await failed;
    assert.equal(control.stop(), stopping); assert.equal(reads, 1);
    const snapshot = control.getModuleAssemblySnapshot();
    for (const binding of storage.moduleAssembly!.bindings) assert.ok(snapshot.bindings.some(item => item.value === binding.value && item.record === binding.record));
    await writeFile(join(home, 'observations.json'), JSON.stringify({ standalone, reads, originalRefusalRetained: true, originalRecordsRetained: true, stopCached: true }));
  } finally { release(); await Promise.allSettled([operation, stopping]); }
});
