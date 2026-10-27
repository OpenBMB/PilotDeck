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

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

for (const gate of ['daily_budget', 'cooldown'] as const) {
  test(`W5 AO concurrent native ticks must revalidate ${gate} after another original fire commits`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-stale-gate-'));
    const projectKey = join(home, 'project'); await mkdir(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const state = new DiscoveryStateStore(storage.paths), now = new Date('2026-10-25T05:00:00Z');
    await state.write(defaultDiscoveryState(now));
    const config = parseAlwaysOnConfig({ trigger: { dailyBudget: gate === 'daily_budget' ? 1 : 10,
      cooldownMinutes: gate === 'cooldown' ? 60 : 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
    const entered = deferred(), release = deferred(), read = storage.stateStore.read.bind(storage.stateStore);
    let reads = 0, fires = 0, identities = 0;
    storage.stateStore.read = async at => {
      const original = await read(at);
      if (++reads === 1) {
        assert.equal(original.todayRunCount, 0); assert.equal(original.lastFireCompletedAt, undefined);
        entered.resolve(); await release.promise;
      }
      return original;
    };
    const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now), now: () => now,
      uuid: () => 'original-' + ++identities, isSessionInFlight: () => false, logger: { info() {}, warn() {} },
      fire: { async run(input: { runId: string; startedAt: Date }) {
        fires++; assert.equal(existsSync(storage.paths.discoveryLockFile), true);
        await state.markFireCompleted({ outcome: 'executed', runId: input.runId, now });
        return { outcome: 'executed' };
      } } as unknown as DiscoveryFire });
    const first = scheduler.runTickOnce(), observed = Promise.allSettled([first]);
    let resumed: unknown;
    try {
      await entered.promise;
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' });
      const committed = await state.read(now); assert.equal(committed.todayRunCount, 1);
      assert.equal(committed.lastFireCompletedAt, now.toISOString()); assert.equal(fires, 1);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      // A new call sees committed gates while the older call still owns its original state snapshot.
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: gate });
      release.resolve(); resumed = await first;
      const cold = await state.read(now);
      assert.equal(cold.todayRunCount, fires); assert.equal(cold.lastFireCompletedAt, now.toISOString());
      t.diagnostic(JSON.stringify({ gate, resumed, fires, persistedCount: cold.todayRunCount,
        finalRunId: cold.lastRunId, lockPresent: existsSync(storage.paths.discoveryLockFile), realGatewayCalls: 0 }));
    } finally { release.resolve(); await observed; await scheduler.stop(); }
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.deepEqual(resumed, { outcome: 'blocked', reason: gate }, 'A stale waiting tick must observe the original committed gate before a new fire');
    assert.equal(fires, 1, 'Native lock must not permit stale pre-lock state to bypass a committed gate');
  });
}
