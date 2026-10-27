import assert from 'node:assert/strict';
import { existsSync } from './W5-archive-inputs-20261026.mjs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';

const previous = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-crash-recovery-b';
const originalLock = join(previous, 'automation-crash-OrNWxM/always-on/projects/Users-a1-.codex-artifacts-pilotdeck-nonfrontend-20261022-W5-r0503-automation-crash-recovery-b-automation-crash-OrNWxM-project/locks/discovery.lock');

test('W5 3700 native Always-On cold scheduler preserves proven dead owner residual lock and blocks without budget or replay', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const originalFiles = [join(previous, 'receipt.json'), join(previous, 'test.log'), originalLock];
  const originalEvidence = await Promise.all(originalFiles.map(async path => ({ path, bytes: await readFile(path), mtime: (await stat(path)).mtimeMs })));
  const prior = JSON.parse(originalEvidence[0]!.bytes.toString()); assert.equal(prior.exit_code, 0);
  assert.deepEqual(prior.passing, ['ok 1 - W5 3060 actual killed automation process recovers original Cron unknown and refuses original apply without replay']);
  for (const line of ['# tests 1', '# pass 1', '# fail 0', '# cancelled 0', '# skipped 0']) assert.ok(originalEvidence[1]!.bytes.toString().split('\n').includes(line));
  const lockBytes = originalEvidence[2]!.bytes, owner = JSON.parse(lockBytes.toString());
  assert.equal(owner.runId, 'original-apply'); assert.ok(Number.isSafeInteger(owner.pid));
  assert.throws(() => process.kill(owner.pid, 0), error => (error as NodeJS.ErrnoException).code === 'ESRCH');
  const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-residual-lock-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-23T00:02:00Z'), workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.cycleStore.updateStatus('cycle', 'result_unknown', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  await storage.stateStore.markFireStarted('original-discovery', now);
  await mkdir(storage.paths.locksDir, { recursive: true }); await writeFile(storage.paths.discoveryLockFile, lockBytes);
  const tracked = [storage.paths.stateFile, storage.paths.cycleIndexFile, storage.paths.discoveryLockFile];
  const before = await Promise.all(tracked.map(async path => ({ path, bytes: await readFile(path), mtime: (await stat(path)).mtimeMs })));
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true }; config.trigger.cooldownMinutes = 0;
  let uuids = 0, submits = 0, aborts = 0, closes = 0;
  const runtimes: ReturnType<typeof createAlwaysOnRuntime>[] = [];
  try {
    for (let generation = 0; generation < 2; generation++) {
      const runtime = createAlwaysOnRuntime({ config, pilotHome: home, projectKey, alwaysOnStorageProvider: { create: () => storage },
        now: () => now, uuid: () => { uuids++; return 'must-not-allocate'; }, skipToolCreation: true, logger: { info() {}, warn() {} } });
      runtimes.push(runtime);
      runtime.bindAgentGateway({ async *submitTurn() { submits++; assert.fail('residual lock must not replay or create discovery work'); },
        async abortTurn() { aborts++; }, async closeSession() { closes++; } });
      await runtime.start();
      const scheduler = (runtime as unknown as { scheduler: DiscoveryScheduler }).scheduler; assert.ok(scheduler);
      for (let tick = 0; tick < 2; tick++) assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'lock_busy' });
      await runtime.stop();
      for (const original of before) {
        assert.deepEqual(await readFile(original.path), original.bytes); assert.equal((await stat(original.path)).mtimeMs, original.mtime);
      }
      assert.equal((await storage.stateStore.read(now)).todayRunCount, 1);
      assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
      assert.equal(existsSync(storage.paths.runHistoryFile), false); assert.equal(existsSync(storage.paths.eventsFile), false);
    }
    assert.deepEqual({ uuids, submits, aborts, closes }, { uuids: 0, submits: 0, aborts: 0, closes: 0 });
    for (const original of originalEvidence) {
      assert.deepEqual(await readFile(original.path), original.bytes); assert.equal((await stat(original.path)).mtimeMs, original.mtime);
    }
    t.diagnostic(JSON.stringify({ originalDeadPid: owner.pid, originalRunId: owner.runId, nativeGenerations: 2, blockedTicks: 4,
      startupSucceededWithoutStaleLockRecovery: true, lockPreserved: true, budget: 1, cycleStatus: 'result_unknown', effects: 0 }));
  } finally { await Promise.allSettled(runtimes.map(runtime => runtime.stop())); }
});
