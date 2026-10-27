import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }

test('W5 AO queued old-day dormancy clear resets a committed next-day native budget', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-queued-day-'));
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const oldDay = new Date('2026-10-25T23:59:59Z'), nextDay = new Date('2026-10-26T00:00:01Z');
  const starter = new DiscoveryStateStore(paths), cleaner = new DiscoveryStateStore(paths);
  await starter.write({ ...defaultDiscoveryState(oldDay), todayRunCount: 4, consecutiveFailures: 2,
    activeWorkCycleId: 'original-cycle', lastRunId: 'old-run', dormant: { since: oldDay.toISOString(), lastBaselineAt: oldDay.toISOString() } });
  const entered = gate(), release = gate(), nativeRead = starter.read.bind(starter);
  starter.read = async now => {
    const original = await nativeRead(now);
    assert.equal(original.todayKey, '2026-10-26'); assert.equal(original.todayRunCount, 0);
    entered.resolve(); await release.promise; return original;
  };
  const started = starter.markFireStarted('new-day-run', nextDay), observed = Promise.allSettled([started]);
  let clearing: ReturnType<typeof cleaner.clearDormant> | undefined;
  try {
    await entered.promise;
    clearing = cleaner.clearDormant(oldDay);
    release.resolve();
    const admitted = await started;
    assert.equal(admitted.todayKey, '2026-10-26'); assert.equal(admitted.todayRunCount, 1);
    const cleared = await clearing;
    assert.equal(cleared.todayKey, '2026-10-25'); assert.equal(cleared.todayRunCount, 0);
    assert.equal(cleared.lastRunId, 'new-day-run'); assert.equal(cleared.lastFireStartedAt, nextDay.toISOString());
    assert.equal(cleared.dormant, undefined); assert.equal(cleared.activeWorkCycleId, 'original-cycle');
    assert.equal(cleared.consecutiveFailures, 2);
    const persisted = JSON.parse(await readFile(paths.stateFile, 'utf8'));
    assert.equal(persisted.todayKey, '2026-10-25'); assert.equal(persisted.todayRunCount, 0);
    const cold = await new DiscoveryStateStore(paths).read(nextDay);
    assert.equal(cold.todayKey, '2026-10-26'); assert.equal(cold.todayRunCount, 0);
    assert.equal(cold.lastRunId, 'new-day-run'); assert.equal(cold.lastFireStartedAt, nextDay.toISOString());
    t.diagnostic(JSON.stringify({ originalCount: 4, admittedNextDayCount: admitted.todayRunCount,
      queuedOldDay: oldDay.toISOString(), persistedDay: persisted.todayKey, persistedCount: persisted.todayRunCount,
      coldNextDayCount: cold.todayRunCount, retainedRun: cold.lastRunId, schedulerOrGatewayEffects: 0 }));
  } finally { release.resolve(); await observed; await clearing; starter.read = nativeRead; }
});

test('W5 actual AO scheduler admits a second daily-budget-one fire after queued old-day pointer clear', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-queued-day-scheduler-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const oldDay = new Date('2026-10-25T23:59:59Z'), nextDay = new Date('2026-10-26T00:00:01Z');
  const cleaner = new DiscoveryStateStore(storage.paths);
  await cleaner.write({ ...defaultDiscoveryState(oldDay), todayRunCount: 4, activeWorkCycleId: 'original-cycle', lastRunId: 'old-run' });
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
  const entered = gate(), release = gate(), nativeRead = storage.stateStore.read.bind(storage.stateStore);
  let reads = 0, fires = 0, ids = 0;
  storage.stateStore.read = async now => {
    const original = await nativeRead(now);
    if (++reads === 3) { entered.resolve(); await release.promise; }
    return original;
  };
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => nextDay),
    now: () => nextDay, uuid: () => 'admitted-' + ++ids, isSessionInFlight: () => false, logger: { info() {}, warn() {} },
    fire: { async run(input: { runId: string }) {
      fires++; assert.ok(existsSync(storage.paths.discoveryLockFile));
      await cleaner.markFireCompleted({ outcome: 'executed', runId: input.runId, now: nextDay });
      return { outcome: 'executed' };
    } } as unknown as DiscoveryFire });
  const first = scheduler.runTickOnce(), observed = Promise.allSettled([first]);
  let clear: ReturnType<typeof cleaner.clearActiveWorkCycleId> | undefined;
  try {
    await entered.promise; assert.ok(existsSync(storage.paths.discoveryLockFile));
    clear = cleaner.clearActiveWorkCycleId(oldDay);
    release.resolve();
    assert.deepEqual(await first, { outcome: 'fired' }); await clear;
    const afterFirst = await new DiscoveryStateStore(storage.paths).read(nextDay);
    assert.equal(afterFirst.todayRunCount, 0); assert.equal(afterFirst.activeWorkCycleId, undefined);
    assert.equal(afterFirst.lastRunId, 'admitted-1'); assert.equal(fires, 1);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' });
    assert.equal(fires, 2); assert.equal((await cleaner.read(nextDay)).todayRunCount, 1);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
    assert.equal(ids, 2); assert.equal(fires, 2);
    await scheduler.stop(); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    t.diagnostic(JSON.stringify({ configuredDailyBudget: 1, oldDayClearQueuedUnderLock: true,
      countAfterFirstFire: afterFirst.todayRunCount, controlledFires: fires, finalCount: 1, thirdTick: 'daily_budget', realGatewayEffects: 0 }));
  } finally { release.resolve(); await observed; await clear; await scheduler.stop(); storage.stateStore.read = nativeRead; }
});
