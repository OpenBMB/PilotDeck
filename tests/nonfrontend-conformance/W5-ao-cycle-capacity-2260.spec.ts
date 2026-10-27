import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function fixture() {
  const home = await mkdtemp(join(root!, 'cycle-capacity-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const config = parseAlwaysOnConfig({ trigger: { cooldownMinutes: 0, dailyBudget: 4 },
    projects: { [projectKey]: { enabled: true } } }, [])!;
  const cycle = await storage.cycleStore.create({ projectKey, runId: 'original-parent', strategy: 'snapshot-copy', cwd: projectKey, metadata: {} }, 'original-parent', 'original-cycle', now);
  for (const id of ['one', 'two', 'three']) await storage.cycleStore.addPlan(cycle.id, id);
  await storage.stateStore.setActiveWorkCycleId(cycle.id, now);
  let effects = 0, ids = 0;
  const fire = { async run() { effects++; return { outcome: 'executed' }; } } as unknown as DiscoveryFire;
  const scheduler = () => new DiscoveryScheduler({ config, projectKey, ...storage, fire,
    leases: new ChannelLeaseRegistry(() => now), uuid: () => 'admitted-' + ++ids, now: () => now,
    logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
  return { storage, scheduler, counts: () => ({ effects, ids }) };
}

test('W5 2260 native full active cycle blocks before claim and cold scheduler admits only after archive', async () => {
  const f = await fixture(), scheduler = f.scheduler();
  const stateBefore = await readFile(f.storage.paths.stateFile), cyclesBefore = await readFile(f.storage.paths.cycleIndexFile);
  const stateTime = (await stat(f.storage.paths.stateFile)).mtimeMs;
  try {
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'cycle_full' });
    assert.deepEqual(f.counts(), { effects: 0, ids: 0 });
    assert.ok((await readFile(f.storage.paths.stateFile)).equals(stateBefore));
    assert.ok((await readFile(f.storage.paths.cycleIndexFile)).equals(cyclesBefore));
    assert.equal((await stat(f.storage.paths.stateFile)).mtimeMs, stateTime);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
  } finally { await scheduler.stop(); }
  const cold = f.scheduler();
  try {
    assert.deepEqual(await cold.runTickOnce(), { outcome: 'blocked', reason: 'cycle_full' });
    await new WorkCycleStore(f.storage.paths).updateStatus('original-cycle', 'archived', now);
    assert.deepEqual(await cold.runTickOnce(), { outcome: 'fired' });
    assert.deepEqual(f.counts(), { effects: 1, ids: 1 });
    const state = await new DiscoveryStateStore(f.storage.paths).read(now);
    assert.equal(state.todayRunCount, 1); assert.equal(state.lastRunId, 'admitted-1');
    assert.equal(state.activeWorkCycleId, 'original-cycle');
    assert.equal((await new WorkCycleStore(f.storage.paths).getRecord('original-cycle'))?.status, 'archived');
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
  } finally { await cold.stop(); }
});

test('W5 2260 stop drains admitted native cycle read and prevents late claim or budget write', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const getRecord = f.storage.cycleStore.getRecord.bind(f.storage.cycleStore);
  f.storage.cycleStore.getRecord = async id => { entered.resolve(); await release.promise; return getRecord(id); };
  const scheduler = f.scheduler(), before = await readFile(f.storage.paths.stateFile);
  const tick = scheduler.runTickOnce(); await entered.promise;
  let stopped = false; const stopping = scheduler.stop().then(() => { stopped = true; });
  try {
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    assert.deepEqual(f.counts(), { effects: 0, ids: 0 });
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    assert.ok((await readFile(f.storage.paths.stateFile)).equals(before));
    release.resolve();
    assert.deepEqual(await tick, { outcome: 'blocked', reason: 'project_disabled' });
    await stopping; assert.equal(stopped, true);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
    assert.ok((await readFile(f.storage.paths.stateFile)).equals(before));
    assert.deepEqual(f.counts(), { effects: 0, ids: 0 });
  } finally { release.resolve(); await tick; await stopping; }
});

test('W5 2260 native cycle read refusal retains exact caller cause without claim or budget write', async () => {
  for (const cause of [new Error('original cycle read failure'), undefined]) {
    const f = await fixture(), before = await readFile(f.storage.paths.stateFile);
    const cycles = await readFile(f.storage.paths.cycleIndexFile);
    f.storage.cycleStore.getRecord = async () => { throw cause; };
    const scheduler = f.scheduler();
    try {
      await assert.rejects(scheduler.runTickOnce(), error => Object.is(error, cause));
      assert.deepEqual(f.counts(), { effects: 0, ids: 0 });
      assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
      assert.ok((await readFile(f.storage.paths.stateFile)).equals(before));
      assert.ok((await readFile(f.storage.paths.cycleIndexFile)).equals(cycles));
    } finally { await scheduler.stop(); }
  }
});
