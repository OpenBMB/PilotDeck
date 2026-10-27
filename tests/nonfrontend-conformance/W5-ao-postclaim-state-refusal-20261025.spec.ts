import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { AlwaysOnError } from '../../src/always-on/protocol/errors.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 AO Scheduler stop drains postclaim dormant-clear refusal and cold retry retains consumed budget', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  for (const reason of [new Error('original postclaim state read refusal'), undefined]) {
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-postclaim-refusal-')), projectKey = join(home, 'project');
    await mkdir(projectKey);
    const now = new Date('2026-10-25T00:00:00Z');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
    const entered = deferred(), release = deferred(), read = storage.stateStore.read.bind(storage.stateStore);
    let reads = 0, fires = 0, ids = 0;
    storage.stateStore.read = async at => {
      reads++;
      if (reads === 4) {
        assert.equal(existsSync(storage.paths.discoveryLockFile), true);
        entered.resolve(); await release.promise; throw reason;
      }
      return read(at);
    };
    const deps = { ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now), now: () => now,
      uuid: () => 'postclaim-' + ++ids, logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
      fire: { async run() { fires++; return { outcome: 'executed' }; } } as unknown as DiscoveryFire };
    const scheduler = new DiscoveryScheduler(deps), tick = scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
    let stopping: Promise<void> | undefined;
    try {
      await entered.promise;
      assert.equal(reads, 4); assert.equal(fires, 0);
      const committedBytes = await readFile(storage.paths.stateFile);
      const state = await new DiscoveryStateStore(storage.paths).read(now);
      assert.equal(state.todayRunCount, 1); assert.equal(state.lastRunId, 'postclaim-1');
      assert.equal(state.lastFireStartedAt, now.toISOString()); assert.equal(state.lastFireCompletedAt, undefined);
      let stopped = false;
      stopping = scheduler.stop(); assert.equal(scheduler.stop(), stopping); void stopping.then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
      release.resolve(); const [result] = await observed;
      assert.equal(result.status, 'rejected');
      if (result.status === 'rejected') {
        assert.ok(result.reason instanceof AlwaysOnError); assert.equal(result.reason.code, 'internal');
        assert.equal(result.reason.message, reason instanceof Error ? reason.message : 'undefined');
        assert.notEqual(result.reason, reason);
      }
      await stopping; assert.equal(stopped, true); assert.equal(fires, 0);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      assert.ok((await readFile(storage.paths.stateFile)).equals(committedBytes));
      storage.stateStore.read = read;
      const retry = new DiscoveryScheduler(deps);
      try { assert.deepEqual(await retry.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' }); }
      finally { await retry.stop(); }
      assert.equal(ids, 1); assert.equal(fires, 0);
      assert.ok((await readFile(storage.paths.stateFile)).equals(committedBytes));
      assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).todayRunCount, 1);
      t.diagnostic(JSON.stringify({ refusal: reason instanceof Error ? 'Error' : 'undefined', exactNativeStage: 'clearDormant read after markFireStarted',
        wrappedInternalFailure: true, lockReleased: true, stopJoined: true, coldRetry: 'daily_budget', consumedBudget: 1, fires }));
    } finally { release.resolve(); await observed; storage.stateStore.read = read; await scheduler.stop(); }
  }
});
