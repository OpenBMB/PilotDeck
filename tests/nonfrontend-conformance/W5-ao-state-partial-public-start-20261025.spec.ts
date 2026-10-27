import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 AO partial state publication fences queued mutation and public startup until explicit original restoration', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-state-partial-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const now = new Date('2026-10-25T00:00:00Z');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  await new DiscoveryStateStore(storage.paths).write({ ...defaultDiscoveryState(now), todayRunCount: 3, lastRunId: 'original', activeWorkCycleId: 'cycle' });
  const originalBytes = await readFile(storage.paths.stateFile);
  const successor = new DiscoveryStateStore(storage.paths), successorRead = successor.read.bind(successor);
  let reads = 0, writes = 0, effects = 0;
  successor.read = async at => { reads++; return successorRead(at); };
  const entered = deferred(), release = deferred(), nativeWrite = fs.promises.writeFile;
  const refusal = Object.assign(new Error('original partial state publication refusal'), { code: 'EIO' });
  const prefix = '{"schemaVersion":1,"todayRunCount":';
  fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
    if (String(args[0]) === storage.paths.stateFile) {
      writes++; await nativeWrite(storage.paths.stateFile, prefix); entered.resolve(); await release.promise; throw refusal;
    }
    return nativeWrite(...args);
  }) as typeof fs.promises.writeFile;
  syncBuiltinESMExports();
  const failed = storage.stateStore.markFireStarted('failed-parent', now);
  const failureObserved = failed.then(() => ({ status: 'fulfilled' as const }), reason => ({ status: 'rejected' as const, reason }));
  let queued: Promise<unknown> | undefined;
  const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 60;
  config.projects = { [projectKey]: { enabled: true } };
  const runtime = createAlwaysOnRuntime({ pilotHome: home, projectKey, config, now: () => now, skipToolCreation: true,
    alwaysOnStorageProvider: { create: () => storage }, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  const invalid = (error: unknown) => error instanceof Error && /Invalid Always-On state JSON/.test(error.message) && error.cause instanceof SyntaxError;
  try {
    await entered.promise;
    queued = successor.clearActiveWorkCycleId(now);
    const queuedRejected = assert.rejects(queued, invalid);
    await new Promise(resolve => setImmediate(resolve)); assert.equal(reads, 0);
    assert.equal(await readFile(storage.paths.stateFile, 'utf8'), prefix);
    release.resolve(); const first = await failureObserved;
    assert.equal(first.status, 'rejected'); if (first.status === 'rejected') assert.equal(first.reason, refusal);
    await queuedRejected; assert.equal(reads, 1); assert.equal(writes, 1);
    fs.promises.writeFile = nativeWrite; syncBuiltinESMExports();
    const damagedMtime = (await stat(storage.paths.stateFile)).mtimeMs;
    await assert.rejects(runtime.start(), invalid);
    await assert.rejects(new DiscoveryStateStore(storage.paths).read(now), invalid);
    await assert.rejects(successor.setDormant(now), invalid);
    assert.equal(await readFile(storage.paths.stateFile, 'utf8'), prefix);
    assert.equal((await stat(storage.paths.stateFile)).mtimeMs, damagedMtime);
    assert.equal(effects, 0); assert.equal(fs.existsSync(storage.paths.discoveryLockFile), false);
    // Restoration is an explicit fixture recovery step, not automatic store repair.
    await writeFile(storage.paths.stateFile, originalBytes);
    await runtime.start(); await runtime.stop();
    assert.ok((await readFile(storage.paths.stateFile)).equals(originalBytes));
    const restored = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(restored.todayRunCount, 3); assert.equal(restored.lastRunId, 'original'); assert.equal(restored.activeWorkCycleId, 'cycle');
    const retried = await successor.markFireStarted('explicit-retry', now);
    assert.equal(retried.todayRunCount, 4); assert.equal(retried.activeWorkCycleId, 'cycle');
    assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).lastRunId, 'explicit-retry');
    assert.equal(effects, 0); assert.equal(fs.existsSync(storage.paths.discoveryLockFile), false);
    t.diagnostic(JSON.stringify({ partialWriteAttempts: writes, queuedColdParseRefusal: true, publicStartupRefused: true,
      damagedBytesMtimePreserved: true, recovery: 'explicit original-byte restoration', restoredBudget: 3, retryBudget: 4, effects }));
  } finally {
    release.resolve(); await failureObserved; await Promise.allSettled(queued ? [queued] : []);
    fs.promises.writeFile = nativeWrite; syncBuiltinESMExports(); await runtime.stop();
  }
});
