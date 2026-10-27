import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));

async function fixture(failure?: Error) {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'project-authority-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const native = createNativeAlwaysOnProjectStorageProvider(), selected: ReturnType<typeof native.create>[] = [];
  const entered = deferred(), release = deferred(); let reads = 0;
  const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: new SessionConfigOverrides(),
    agentGateway: { async *submitTurn() { assert.fail('Missing cycle has no turn'); }, async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No close'); } },
    alwaysOnStorageProvider: { getModuleAssemblySnapshot: () => native.getModuleAssemblySnapshot!(), create(input) {
      const storage = native.create(input), original = storage.cycleStore.getRecord.bind(storage.cycleStore);
      storage.cycleStore.getRecord = async id => { reads++; entered.resolve(); await release.promise; if (failure) throw failure; return original(id); };
      selected.push(storage); return storage;
    } } });
  const input = { projectKey, projectName: 'authority', workCycleId: 'missing' };
  return { control, selected, entered, release, input, reads: () => reads };
}

test('W5 repeated and concurrent standalone applies retain one exact project authority through successful drain', async () => {
  const f = await fixture(); const first = f.control.applyCycle(f.input); await f.entered.promise;
  const second = f.control.applyCycle({ ...f.input, projectKey: join(f.input.projectKey, '.') }); await tick();
  const selected = f.control.getModuleAssemblySnapshot(), frozen = JSON.stringify(selected.records);
  assert.equal(f.selected.length, 1); assert.equal(f.reads(), 2);
  const original = f.selected[0].moduleAssembly!.bindings;
  for (const binding of original) assert.ok(selected.bindings.some(item => item.value === binding.value && item.record === binding.record));
  f.release.resolve();
  assert.equal((await first).error?.code, 'cycle_not_found'); assert.equal((await second).error?.code, 'cycle_not_found');
  assert.equal((await f.control.applyCycle(f.input)).error?.code, 'cycle_not_found'); assert.equal(f.selected.length, 1);
  const stopping = f.control.stop(); assert.equal(f.control.stop(), stopping); await stopping;
  const after = f.control.getModuleAssemblySnapshot();
  for (const binding of original) {
    const retainedProvider = binding.value !== f.selected[0].stateStore && binding.value !== f.selected[0].planStore
      && binding.value !== f.selected[0].cycleStore && binding.value !== f.selected[0].reportStore && binding.value !== f.selected[0].eventStore;
    assert.equal(after.records.includes(binding.record), retainedProvider);
  }
  assert.equal(JSON.stringify(selected.records), frozen);
  await assert.rejects(f.control.applyCycle(f.input), /draining or stopped/);
});

test('W5 standalone failed original drain retains exact project records and original error', async () => {
  const error = new Error('original project read failed'), f = await fixture(error);
  const operation = f.control.applyCycle(f.input), rejected = assert.rejects(operation, value => value === error);
  await f.entered.promise; const selected = f.control.getModuleAssemblySnapshot();
  let settled = false; const stopping = f.control.stop();
  const failed = assert.rejects(stopping, value => value instanceof AggregateError && value.errors.length === 1 && value.errors[0] === error);
  void stopping.then(() => { settled = true; }, () => { settled = true; });
  await tick(); assert.equal(settled, false); f.release.resolve(); await rejected; await failed;
  assert.equal(f.control.stop(), stopping);
  const after = f.control.getModuleAssemblySnapshot();
  for (const binding of f.selected[0].moduleAssembly!.bindings) {
    assert.ok(selected.bindings.some(item => item.value === binding.value && item.record === binding.record));
    assert.ok(after.bindings.some(item => item.value === binding.value && item.record === binding.record));
  }
});
