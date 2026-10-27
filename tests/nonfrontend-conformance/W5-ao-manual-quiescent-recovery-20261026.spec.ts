import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';

test('W5 private quiescent manual residual-lock recovery restores new admission without replaying original unknown apply', { timeout: 30000 }, async () => {
  const home = process.env.W5_AO_SAVED_HOME!, maintenance = process.env.W5_AO_MAINTENANCE!;
  const projectKey = process.env.W5_AO_ORIGINAL_PROJECT!, now = new Date('2026-10-26T00:00:00Z');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const cycleBefore = { bytes: await readFile(storage.paths.cycleIndexFile), mtime: (await stat(storage.paths.cycleIndexFile, { bigint: true })).mtimeNs };
  const effectsBefore = await readFile(join(home, 'effects.jsonl')), lockBytes = await readFile(storage.paths.discoveryLockFile);
  const lock = JSON.parse(lockBytes.toString()); assert.equal(lock.runId, 'original-apply');
  assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  config.trigger.cooldownMinutes = 0; config.trigger.tickIntervalMinutes = 60;
  const submits: any[] = [], closes: string[] = [];
  let ids = 0;
  function runtime() {
    const value = createAlwaysOnRuntime({ pilotHome: home, projectKey, config, now: () => now, uuid: () => 'manual-new-' + ++ids,
      alwaysOnStorageProvider: { create() { return storage; } }, logger: { info() {}, warn() {} },
      sessionCatalog: { async list() { return []; } } });
    value.bindAgentGateway({ async *submitTurn(input) {
      assert.equal(input.runId, 'manual-new-2.discovery'); submits.push({ runId: input.runId, sessionKey: input.sessionKey });
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No original replay/abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    return value;
  }
  const before = runtime(); let after: ReturnType<typeof runtime> | undefined;
  try {
    await before.start();
    assert.deepEqual(await (before as unknown as { scheduler: DiscoveryScheduler }).scheduler.runTickOnce(), { outcome: 'blocked', reason: 'lock_busy' });
    assert.equal(ids, 0); assert.equal(submits.length, 0); await before.stop();
    // This private clone has one known owner,now stopped;no live shared home is recovered.
    await mkdir(maintenance); execFileSync('cp', ['-cR', home, join(maintenance, 'original-home')]);
    await rename(storage.paths.discoveryLockFile, join(maintenance, 'discovery.lock'));
    assert.deepEqual(await readFile(join(maintenance, 'discovery.lock')), lockBytes);
    after = runtime(); await after.start();
    assert.equal((await after.applyCycle({ projectKey, projectName: 'Original', workCycleId: 'cycle' })).error?.code, 'result_unknown');
    assert.equal(ids, 1);
    assert.equal(submits.length, 0);
    assert.deepEqual(await (after as unknown as { scheduler: DiscoveryScheduler }).scheduler.runTickOnce(), { outcome: 'fired' });
    await after.stop();
    assert.equal(submits.length, 1); assert.deepEqual(closes, [submits[0].sessionKey]);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.deepEqual(await readFile(storage.paths.cycleIndexFile), cycleBefore.bytes);
    assert.equal((await stat(storage.paths.cycleIndexFile, { bigint: true })).mtimeNs, cycleBefore.mtime);
    assert.deepEqual(await readFile(join(home, 'effects.jsonl')), effectsBefore);
    assert.deepEqual(await readFile(join(maintenance, 'original-home/effects.jsonl')), effectsBefore);
    assert.deepEqual(await readFile(join(maintenance, 'discovery.lock')), lockBytes);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'manual-new-2'); assert.equal(history[0].outcome, 'no_plan');
    assert.ok(history.every(row => row.runId !== 'original-apply'));
    await writeFile(process.env.W5_AO_RECOVERY_OBSERVATIONS!, JSON.stringify({ lock, submits, closes, history,
      oldCycleStatus: (await storage.cycleStore.getRecord('cycle'))?.status, cycleBytesNsMtimeUnchanged: true,
      originalEffectsUnchanged: true, maintenance, allPrivateOwnersStoppedBeforeMove: true,
      boundary: 'Private clone of original killed-owner native home;all test-owned runtime writers stopped before explicit operator move;new identity admission only,old unknown refused/unreconciled;no PID-only/TTL/automatic reclaim/live shared-home recovery' }, null, 2));
  } finally { await before.stop(); await after?.stop(); }
});
