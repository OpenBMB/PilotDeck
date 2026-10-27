import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-manager-start-'));
  const projects = ['one', 'two', 'three'].map(name => join(home, name));
  const native = createNativeAlwaysOnProjectStorageProvider();
  const stores = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
  const now = new Date('2026-10-25T00:00:00Z');
  for (let index = 0; index < projects.length; index++) {
    await mkdir(projects[index]);
    await new DiscoveryStateStore(stores[index].paths).write({ ...defaultDiscoveryState(now), lastRunId: 'original-' + index });
  }
  const reads: string[] = [], started: string[] = [], stopped: string[] = [];
  let effects = 0;
  const config = defaultAlwaysOnConfig();
  config.trigger.tickIntervalMinutes = 60;
  config.projects = Object.fromEntries(projects.map(project => [project, { enabled: true }]));
  const originals = stores.map(store => store.stateStore.read.bind(store.stateStore));
  stores.forEach((store, index) => { store.stateStore.read = async at => { reads.push(projects[index]); return originals[index](at); }; });
  const manager = createAlwaysOnManager({ pilotHome: home, config, now: () => now,
    alwaysOnStorageProvider: { create(input) { const index = projects.indexOf(input.projectKey); assert.ok(index >= 0); return stores[index]; } },
    logger: { info(message, data) {
      if (message === 'always-on runtime started') started.push(data?.projectKey as string);
      if (message === 'always-on runtime stopped') stopped.push(data?.projectKey as string);
    }, warn() {} } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  const snapshot = () => Promise.all(stores.map(async store => ({ bytes: await readFile(store.paths.stateFile), mtime: (await stat(store.paths.stateFile)).mtimeMs })));
  return { projects, stores, manager, reads, started, stopped, snapshot, effects: () => effects };
}

test('W5 AO manager second-project startup refusal preserves reason and retries original ready first project', async () => {
  for (const reason of [new Error('second-project-start-refusal'), undefined]) {
    const f = await fixture(), before = await f.snapshot();
    const secondRead = f.stores[1].stateStore.read.bind(f.stores[1].stateStore);
    f.stores[1].stateStore.read = async () => { f.reads.push(f.projects[1]); throw reason; };
    try {
      let rejected = false, caught: unknown;
      try { await f.manager.start(); } catch (error) { rejected = true; caught = error; }
      assert.equal(rejected, true); assert.equal(caught, reason);
      assert.deepEqual(f.reads, f.projects.slice(0, 2));
      assert.deepEqual(f.started, [f.projects[0]]); assert.deepEqual(f.stopped, []);
      assert.deepEqual(await f.snapshot(), before); assert.equal(f.effects(), 0);
      f.stores[1].stateStore.read = secondRead;
      await f.manager.start();
      assert.deepEqual(f.reads, [f.projects[0], f.projects[1], f.projects[1], f.projects[2]]);
      assert.deepEqual(f.started, [f.projects[0], ...f.projects]);
      assert.deepEqual(await f.snapshot(), before); assert.equal(f.effects(), 0);
    } finally { f.stores[1].stateStore.read = secondRead; await f.manager.stop(); }
    assert.deepEqual([...f.stopped].sort(), [...f.projects].sort());
    assert.deepEqual(await f.snapshot(), before); assert.equal(f.effects(), 0);
  }
});

test('W5 AO manager stop joins held second-project startup and prevents third-project admission', async () => {
  const f = await fixture(), before = await f.snapshot(), entered = deferred(), release = deferred();
  const secondRead = f.stores[1].stateStore.read.bind(f.stores[1].stateStore);
  f.stores[1].stateStore.read = async at => { entered.resolve(); await release.promise; return secondRead(at); };
  const starting = f.manager.start();
  const startResult = starting.then(() => ({ ok: true, error: undefined }), error => ({ ok: false, error }));
  let settled = false;
  try {
    await entered.promise;
    const stopping = f.manager.stop();
    assert.equal(f.manager.stop(), stopping);
    void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    assert.deepEqual(f.started, [f.projects[0]]);
    const late = await f.manager.rerunPlan({ projectKey: f.projects[2], planId: 'missing' });
    assert.equal(late.error?.code, 'not_ready'); assert.equal(f.effects(), 0);
    release.resolve();
    await stopping;
    const result = await startResult;
    assert.equal(result.ok, false); assert.match(String(result.error), /manager is draining/);
    assert.deepEqual(f.reads, f.projects.slice(0, 2));
    assert.deepEqual([...f.stopped].sort(), [...f.projects].sort());
    await assert.rejects(f.manager.start(), /manager is draining/);
    assert.deepEqual(await f.snapshot(), before); assert.equal(f.effects(), 0);
  } finally { release.resolve(); await startResult; f.stores[1].stateStore.read = secondRead; await f.manager.stop(); }
});
