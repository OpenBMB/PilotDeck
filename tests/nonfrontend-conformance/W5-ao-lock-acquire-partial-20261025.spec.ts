import assert from 'node:assert/strict';
import fs, { existsSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }
async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }

test('W5 AO partial native lock acquisition refusal preserves exact failure and residual before budget admission', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  for (const mode of ['prewrite', 'partial'] as const) {
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-lock-acquire-' + mode + '-'));
    const projectKey = join(home, 'project'); await mkdir(projectKey);
    const now = new Date('2026-10-25T03:00:00Z');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    await new DiscoveryStateStore(storage.paths).write({ ...defaultDiscoveryState(now), todayRunCount: 3, lastRunId: 'seed' });
    const before = await snapshot(storage.paths.stateFile);
    const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 10, cooldownMinutes: 0 },
      projects: { [projectKey]: { enabled: true } } }, [])!;
    let fires = 0, ids = 0, lockWrites = 0, unlinks = 0;
    const deps = { ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now), now: () => now,
      uuid: () => 'attempt-' + ++ids, isSessionInFlight: () => false, logger: { info() {}, warn() {} },
      fire: { async run(input: { runId: string }) {
        fires++; await storage.stateStore.markFireCompleted({ outcome: 'executed', runId: input.runId, now });
        return { outcome: 'executed' };
      } } as unknown as DiscoveryFire };
    const entered = gate(), release = gate();
    const refusal = Object.assign(new Error('Original native lock acquisition EIO: ' + mode), { code: 'EIO' });
    const nativeWrite = fs.promises.writeFile, nativeUnlink = fs.promises.unlink;
    const prefix = '{"pid":';
    fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
      if (String(args[0]) !== storage.paths.discoveryLockFile) return nativeWrite(...args);
      lockWrites++; assert.deepEqual(args[2], { flag: 'wx' });
      if (mode === 'partial') await nativeWrite(args[0], prefix, args[2]);
      entered.resolve(); await release.promise; throw refusal;
    }) as typeof fs.promises.writeFile;
    fs.promises.unlink = (async (...args: Parameters<typeof fs.promises.unlink>) => {
      if (String(args[0]) === storage.paths.discoveryLockFile) unlinks++;
      return nativeUnlink(...args);
    }) as typeof fs.promises.unlink;
    syncBuiltinESMExports();
    const scheduler = new DiscoveryScheduler(deps), tick = scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
    let stopping: Promise<void> | undefined;
    try {
      await entered.promise; assert.equal(ids, 1); assert.equal(fires, 0);
      assert.equal(existsSync(storage.paths.discoveryLockFile), mode === 'partial');
      assert.deepEqual(await snapshot(storage.paths.stateFile), before);
      let stopped = false; stopping = scheduler.stop(); assert.equal(scheduler.stop(), stopping);
      void stopping.then(() => { stopped = true; });
      await new Promise<void>(done => setImmediate(done)); assert.equal(stopped, false);
      release.resolve(); const [result] = await observed;
      assert.equal(result.status, 'rejected'); if (result.status === 'rejected') assert.equal(result.reason, refusal);
      await stopping; assert.equal(stopped, true); assert.equal(unlinks, 0); assert.equal(lockWrites, 1);
      assert.deepEqual(await snapshot(storage.paths.stateFile), before);
    } finally {
      release.resolve(); await observed; await scheduler.stop();
      fs.promises.writeFile = nativeWrite; fs.promises.unlink = nativeUnlink; syncBuiltinESMExports();
    }
    const successor = new DiscoveryScheduler({ ...deps, stateStore: new DiscoveryStateStore(storage.paths) });
    try {
      if (mode === 'partial') {
        const residual = await snapshot(storage.paths.discoveryLockFile);
        assert.equal(residual.bytes.toString(), prefix);
        for (let i = 0; i < 2; i++) assert.deepEqual(await successor.runTickOnce(), { outcome: 'blocked', reason: 'lock_busy' });
        assert.deepEqual(await snapshot(storage.paths.discoveryLockFile), residual);
        assert.deepEqual(await snapshot(storage.paths.stateFile), before);
        assert.equal(fires, 0); assert.equal(ids, 1);
      } else {
        assert.deepEqual(await successor.runTickOnce(), { outcome: 'fired' });
        assert.equal(fires, 1); assert.equal(ids, 2); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
        const cold = await new DiscoveryStateStore(storage.paths).read(now);
        assert.equal(cold.todayRunCount, 4); assert.equal(cold.lastRunId, 'attempt-2');
        assert.equal(cold.lastFireOutcome, 'executed');
      }
    } finally { await successor.stop(); }
    t.diagnostic(JSON.stringify({ mode, failedLockWrites: lockWrites, unlinkAttemptsAfterFailure: unlinks,
      exactFailureRetained: true, stopWaited: true, failedAttemptBudgetConsumed: 0,
      residualBytes: mode === 'partial' ? prefix.length : 0,
      successor: mode === 'partial' ? 'lock_busy_twice' : 'fired_once', fires, allocatedIds: ids }));
  }
});
