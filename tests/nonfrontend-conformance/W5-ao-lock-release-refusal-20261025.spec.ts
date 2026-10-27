import assert from 'node:assert/strict';
import fs, { existsSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 AO native lock unlink refusal drains stop but retains completed state and blocks cold successor', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-lock-release-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-25T00:00:00Z');
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 10, cooldownMinutes: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
  const entered = gate(), release = gate(), unlink = fs.promises.unlink;
  const refusal = Object.assign(new Error('controlled native lock unlink refusal'), { code: 'EACCES' });
  let unlinks = 0, fires = 0, ids = 0;
  fs.promises.unlink = (async path => {
    if (String(path) !== storage.paths.discoveryLockFile) return unlink(path);
    unlinks++; entered.resolve(); await release.promise; throw refusal;
  }) as typeof fs.promises.unlink;
  syncBuiltinESMExports();
  const deps = { ...storage, config, projectKey, now: () => now, leases: new ChannelLeaseRegistry(() => now),
    logger: { info() {}, warn() {} }, isSessionInFlight: () => false, uuid: () => 'release-' + ++ids,
    fire: { async run(input: { runId: string }) {
      fires++; await storage.stateStore.markFireCompleted({ outcome: 'executed', runId: input.runId, now });
      return { outcome: 'executed' };
    } } as unknown as DiscoveryFire };
  const scheduler = new DiscoveryScheduler(deps), tick = scheduler.runTickOnce();
  const observed = Promise.allSettled([tick]);
  let stopping: Promise<void> | undefined;
  try {
    await entered.promise;
    const lockBytes = await readFile(storage.paths.discoveryLockFile), stateBytes = await readFile(storage.paths.stateFile);
    assert.equal(JSON.parse(lockBytes.toString()).runId, 'release-1');
    const committed = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(committed.todayRunCount, 1); assert.equal(committed.lastFireOutcome, 'executed');
    assert.equal(committed.lastFireCompletedAt, now.toISOString());
    let tickSettled = false, stopSettled = false;
    void tick.then(() => { tickSettled = true; });
    stopping = scheduler.stop(); assert.equal(scheduler.stop(), stopping);
    void stopping.then(() => { stopSettled = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(tickSettled, false); assert.equal(stopSettled, false);
    release.resolve(); assert.deepEqual(await tick, { outcome: 'fired' }); await stopping;
    assert.equal(tickSettled, true); assert.equal(stopSettled, true);
    assert.equal(unlinks, 1); assert.equal(fires, 1); assert.equal(ids, 1);
    assert.deepEqual(await readFile(storage.paths.discoveryLockFile), lockBytes);
    assert.deepEqual(await readFile(storage.paths.stateFile), stateBytes);
    fs.promises.unlink = unlink; syncBuiltinESMExports();
    const cold = new DiscoveryScheduler({ ...deps, stateStore: new DiscoveryStateStore(storage.paths) });
    try {
      assert.deepEqual(await cold.runTickOnce(), { outcome: 'blocked', reason: 'lock_busy' });
      assert.deepEqual(await cold.runTickOnce(), { outcome: 'blocked', reason: 'lock_busy' });
    } finally { await cold.stop(); }
    assert.equal(unlinks, 1); assert.equal(fires, 1); assert.equal(ids, 1);
    assert.equal(existsSync(storage.paths.discoveryLockFile), true);
    assert.deepEqual(await readFile(storage.paths.stateFile), stateBytes);
    t.diagnostic(JSON.stringify({ originalUnlinkRefusal: 'EACCES', unlinkAttempts: unlinks, stopWaited: true,
      tickResult: 'fired', completedBudget: committed.todayRunCount, residualLock: true, coldTicks: ['lock_busy', 'lock_busy'], fires,
      boundary: 'Original Scheduler/native state and lock;controlled Fire terminal mutation and held fs unlink error. Not actual OS permissions,dead-owner recovery,physical Gateway or automatic lock cleanup policy' }));
  } finally {
    release.resolve(); await observed; await stopping;
    fs.promises.unlink = unlink; syncBuiltinESMExports(); await scheduler.stop();
  }
});
