import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
for (const change of ['session_busy', 'budget_commit'] as const) {
  test(`W5 native AO post-evaluation cycle lookup admits after late ${change} without another gate evaluation`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-postevaluation-')), projectKey = join(home, 'project');
    await mkdir(projectKey);
    const now = new Date('2026-10-25T00:00:00Z');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const state = new DiscoveryStateStore(storage.paths);
    await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'original-cycle' });
    await storage.cycleStore.create({ projectKey, runId: 'seed', strategy: 'snapshot-copy', cwd: join(home, 'workspace'),
      metadata: {} }, 'seed', 'original-cycle', now);
    const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
    const entered = deferred(), release = deferred(), read = storage.cycleStore.getRecord.bind(storage.cycleStore);
    let cycleReads = 0, busy = false, busyCalls = 0, fires = 0, ids = 0;
    storage.cycleStore.getRecord = async id => {
      assert.equal(id, 'original-cycle');
      if (++cycleReads === 2) { assert.ok(existsSync(storage.paths.discoveryLockFile)); entered.resolve(); await release.promise; }
      return read(id);
    };
    const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
      now: () => now, uuid: () => 'admitted-' + ++ids, logger: { info() {}, warn() {} },
      isSessionInFlight() { busyCalls++; return busy; },
      fire: { async run(input: { runId: string; startedAt: Date }) {
        fires++; assert.ok(existsSync(storage.paths.discoveryLockFile));
        await state.markFireCompleted({ outcome: 'executed', runId: input.runId, now });
        return { outcome: 'executed' };
      } } as unknown as DiscoveryFire });
    const tick = scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
    try {
      await entered.promise;
      assert.equal(busyCalls, 2); assert.equal(fires, 0);
      if (change === 'session_busy') busy = true;
      else await new DiscoveryStateStore(storage.paths).markFireStarted('separate-native-commit', now);
      release.resolve(); assert.deepEqual(await tick, { outcome: 'fired' });
      assert.equal(fires, 1); assert.equal(ids, 1); assert.equal(busyCalls, 2);
      const cold = await new DiscoveryStateStore(storage.paths).read(now);
      assert.equal(cold.todayRunCount, change === 'budget_commit' ? 2 : 1);
      assert.equal(cold.lastRunId, 'admitted-1'); assert.equal(cold.activeWorkCycleId, 'original-cycle');
      assert.equal(cold.lastFireOutcome, 'executed');
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: change === 'session_busy' ? 'agent_busy' : 'daily_budget' });
      await scheduler.stop(); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      t.diagnostic(JSON.stringify({ change, nativeLockHeldAtChange: true, heldStage: 'second active-cycle lookup after locked evaluation',
        admission: 'fired', persistedCount: cold.todayRunCount, dailyBudget: 1, fires, gatewayEffects: 0,
        separateBudgetMutation: change === 'budget_commit' ? 'public native mutator outside discovery lock' : null }));
    } finally { release.resolve(); await observed; await scheduler.stop(); }
  });
}
