import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};
const tick = () => new Promise<void>(done => setImmediate(done));

async function fixture(failure?: Error) {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'w4-authority-'));
  const projectKey = join(home, 'project');
  await mkdir(projectKey);
  const native = createNativeAlwaysOnProjectStorageProvider();
  const selected: ReturnType<typeof native.create>[] = [];
  const entered = deferred(), release = deferred();
  let reads = 0;
  const control = createStandaloneAlwaysOnControl({
    pilotHome: home, sessionOverrides: new SessionConfigOverrides(),
    agentGateway: {
      async *submitTurn() { assert.fail('Missing cycle must not dispatch'); },
      async abortTurn() { assert.fail('No abort'); },
      async closeSession() { assert.fail('No session to close'); },
    },
    alwaysOnStorageProvider: {
      getModuleAssemblySnapshot: () => native.getModuleAssemblySnapshot!(),
      create(input) {
        const storage = native.create(input);
        const getRecord = storage.cycleStore.getRecord.bind(storage.cycleStore);
        storage.cycleStore.getRecord = async id => {
          reads++;
          entered.resolve();
          await release.promise;
          if (failure) throw failure;
          return getRecord(id);
        };
        selected.push(storage);
        return storage;
      },
    },
  });
  return { control, selected, entered, release, native, reads: () => reads,
    input: { projectKey, projectName: 'authority', workCycleId: 'missing' } };
}

test('W4 exact five native stores survive held concurrent drain and leave successful stop while provider remains', async () => {
  const f = await fixture();
  const operations: Promise<unknown>[] = [];
  let stopping: Promise<void> | undefined;
  try {
    const first = f.control.applyCycle(f.input);
    operations.push(first);
    await f.entered.promise;
    const second = f.control.applyCycle({ ...f.input, projectKey: f.input.projectKey + '/.' });
    operations.push(second);
    await tick();
    assert.equal(f.reads(), 2);
    assert.equal(f.selected.length, 1);
    const storage = f.selected[0];
    const values = [storage.stateStore, storage.planStore, storage.cycleStore, storage.reportStore, storage.eventStore];
    const bindings = values.map(value => {
      const matches = storage.moduleAssembly!.bindings.filter(binding => binding.value === value);
      assert.equal(matches.length, 1);
      return matches[0];
    });
    const provider = f.native.getModuleAssemblySnapshot!().bindings.find(binding => binding.value === f.native)!;
    assert.ok(provider);
    const before = f.control.getModuleAssemblySnapshot();
    const previousRecords = [...before.records], serialized = JSON.stringify(before.records);
    const present = (snapshot: typeof before) => {
      for (const binding of [...bindings, provider]) {
        assert.ok(snapshot.records.includes(binding.record));
        assert.ok(snapshot.bindings.some(item => item.value === binding.value && item.record === binding.record));
      }
    };
    present(before);
    let settled = false;
    stopping = f.control.stop();
    void stopping.then(() => { settled = true; }, () => { settled = true; });
    assert.equal(f.control.stop(), stopping);
    await tick();
    assert.equal(settled, false);
    present(f.control.getModuleAssemblySnapshot());
    await assert.rejects(f.control.applyCycle(f.input), /draining or stopped/);
    f.release.resolve();
    assert.equal((await first).error?.code, 'cycle_not_found');
    assert.equal((await second).error?.code, 'cycle_not_found');
    await stopping;
    const after = f.control.getModuleAssemblySnapshot();
    for (const binding of bindings) {
      assert.equal(after.records.includes(binding.record), false);
      assert.equal(after.bindings.some(item => item.value === binding.value || item.record === binding.record), false);
    }
    assert.ok(after.bindings.some(item => item.value === provider.value && item.record === provider.record));
    assert.equal(f.selected.length, 1);
    assert.equal(f.reads(), 2);
    assert.equal(JSON.stringify(before.records), serialized);
    assert.ok(before.records.every((record, index) => record === previousRecords[index]));
    await assert.rejects(f.control.applyCycle(f.input), /draining or stopped/);
  } finally {
    f.release.resolve();
    await Promise.allSettled([...operations, ...(stopping ? [stopping] : [])]);
    await f.control.stop();
  }
});

test('W4 failed held original drain retains exact store bindings and cached original error', async () => {
  const error = new Error('W4 original cycle read error');
  const f = await fixture(error);
  const operation = f.control.applyCycle(f.input);
  const rejected = assert.rejects(operation, value => value === error);
  let stopping: Promise<void> | undefined;
  let failed: Promise<void> | undefined;
  try {
    await f.entered.promise;
    const before = f.control.getModuleAssemblySnapshot();
    const bindings = [...f.selected[0].moduleAssembly!.bindings];
    const serialized = JSON.stringify(before.records);
    let settled = false;
    stopping = f.control.stop();
    failed = assert.rejects(stopping, value => value instanceof AggregateError
      && value.errors.length === 1 && value.errors[0] === error);
    void stopping.then(() => { settled = true; }, () => { settled = true; });
    await tick();
    assert.equal(settled, false);
    f.release.resolve();
    await rejected;
    await failed;
    assert.equal(f.control.stop(), stopping);
    const after = f.control.getModuleAssemblySnapshot();
    for (const binding of bindings) {
      assert.ok(before.bindings.some(item => item.value === binding.value && item.record === binding.record));
      assert.ok(after.bindings.some(item => item.value === binding.value && item.record === binding.record));
    }
    assert.equal(JSON.stringify(before.records), serialized);
    assert.equal(f.selected.length, 1);
    await assert.rejects(f.control.applyCycle(f.input), /draining or stopped/);
  } finally {
    f.release.resolve();
    await Promise.allSettled([operation, rejected, ...(stopping ? [stopping] : []), ...(failed ? [failed] : [])]);
    await Promise.allSettled([f.control.stop()]);
  }
});
