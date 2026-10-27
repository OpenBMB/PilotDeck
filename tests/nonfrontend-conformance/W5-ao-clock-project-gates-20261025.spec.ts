import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rmdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-clock-project-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  let now = new Date('2026-10-25T23:59:59Z'), fires = 0, ids = 0;
  const state = new DiscoveryStateStore(storage.paths);
  await state.write({ ...defaultDiscoveryState(now), lastRunId: 'original' });
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0, heartbeatStaleSeconds: 30 },
    projects: { [projectKey]: { enabled: true } } }, [])!;
  const leases = new ChannelLeaseRegistry(() => now), observed: { runId: string; startedAt: string }[] = [];
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases, now: () => now,
    uuid: () => 'admitted-' + ++ids, logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
    fire: { async run(input: { runId: string; startedAt: Date }) {
      fires++; assert.ok(existsSync(storage.paths.discoveryLockFile)); observed.push({ runId: input.runId, startedAt: input.startedAt.toISOString() });
      await state.markFireCompleted({ outcome: 'executed', runId: input.runId, now: input.startedAt });
      return { outcome: 'executed' };
    } } as unknown as DiscoveryFire });
  return { storage, state, config, projectKey, leases, scheduler, observed,
    setNow(value: string) { now = new Date(value); }, now: () => now, fires: () => fires, ids: () => ids };
}

test('W5 native AO locked admission refreshes UTC day after held original prelock snapshot', async t => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const read = f.storage.stateStore.read.bind(f.storage.stateStore); let reads = 0;
  f.storage.stateStore.read = async at => {
    const original = await read(at);
    if (++reads === 1) { assert.equal(original.todayKey, '2026-10-25'); entered.resolve(); await release.promise; }
    return original;
  };
  const tick = f.scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
  try {
    await entered.promise; f.setNow('2026-10-26T00:00:01Z'); release.resolve();
    assert.deepEqual(await tick, { outcome: 'fired' }); await f.scheduler.stop();
    const cold = await new DiscoveryStateStore(f.storage.paths).read(f.now());
    assert.equal(cold.todayKey, '2026-10-26'); assert.equal(cold.todayRunCount, 1);
    assert.equal(cold.lastRunId, 'admitted-1'); assert.equal(cold.lastFireStartedAt, f.now().toISOString());
    assert.equal(cold.lastFireCompletedAt, f.now().toISOString()); assert.equal(f.fires(), 1); assert.equal(f.ids(), 1);
    assert.deepEqual(f.observed, [{ runId: 'admitted-1', startedAt: '2026-10-26T00:00:01.000Z' }]);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    t.diagnostic(JSON.stringify({ oldSnapshotDay: '2026-10-25', admittedDay: cold.todayKey, count: cold.todayRunCount, observed: f.observed, gatewayEffects: 0 }));
  } finally { release.resolve(); await observed; await f.scheduler.stop(); }
});

test('W5 native AO locked evaluation refuses project removed during held authoritative read without budget write', async t => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const before = await readFile(f.storage.paths.stateFile), mtime = (await stat(f.storage.paths.stateFile)).mtimeMs;
  const read = f.storage.stateStore.read.bind(f.storage.stateStore); let reads = 0;
  f.storage.stateStore.read = async at => {
    if (++reads === 2) { assert.ok(existsSync(f.storage.paths.discoveryLockFile)); entered.resolve(); await release.promise; }
    return read(at);
  };
  const tick = f.scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
  try {
    await entered.promise; await rmdir(f.projectKey); release.resolve();
    assert.deepEqual(await tick, { outcome: 'blocked', reason: 'project_missing' }); await f.scheduler.stop();
    assert.equal(f.fires(), 0); assert.equal(f.ids(), 1); assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    assert.ok((await readFile(f.storage.paths.stateFile)).equals(before)); assert.equal((await stat(f.storage.paths.stateFile)).mtimeMs, mtime);
    assert.equal((await f.state.read(f.now())).todayRunCount, 0);
    t.diagnostic(JSON.stringify({ lockProvenPresentBeforeRemoval: true, reason: 'project_missing', identities: f.ids(), fires: f.fires(), stateBytesAndMtimeUnchanged: true }));
  } finally { release.resolve(); await observed; await f.scheduler.stop(); }
});
