import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import type { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-25T00:00:00Z');
async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }; }

test('W5 AO repaired preclaim busy hook and identity refusal preserve exact cause and native budget before explicit retry', async () => {
  for (const phase of ['busy', 'identity'] as const) for (const reason of [new Error('original preclaim refusal'), undefined]) {
    const home = await mkdtemp(join(root!, 'scheduler-preclaim-')), projectKey = join(home, 'project');
    await mkdir(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const config = parseAlwaysOnConfig({ trigger: { cooldownMinutes: 0, dailyBudget: 4 },
      projects: { [projectKey]: { enabled: true } } }, [])!;
    await storage.stateStore.markFireStarted('original-parent', now);
    const before = await snapshot(storage.paths.stateFile);
    let refusing = true, busyCalls = 0, identityCalls = 0, fires = 0;
    const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
      isSessionInFlight() { busyCalls++; if (refusing && phase === 'busy') throw reason; return false; },
      uuid() { identityCalls++; if (refusing && phase === 'identity') throw reason; return 'explicit-retry'; },
      now: () => now, logger: { info() {}, warn() {} },
      fire: { async run(input: { runId: string; startedAt: Date }) {
        fires++; assert.equal(input.runId, 'explicit-retry'); assert.equal(input.startedAt, now);
        assert.equal(existsSync(storage.paths.discoveryLockFile), true);
        const state = await new DiscoveryStateStore(storage.paths).read(now);
        assert.equal(state.lastRunId, 'explicit-retry'); assert.equal(state.todayRunCount, 2);
        return { outcome: 'executed' };
      } } as unknown as DiscoveryFire });
    try {
      const [result] = await Promise.allSettled([scheduler.runTickOnce()]);
      assert.equal(result.status, 'rejected');
      if (result.status === 'rejected') assert.equal(result.reason, reason);
      assert.deepEqual(await snapshot(storage.paths.stateFile), before);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      assert.equal(fires, 0); assert.equal(busyCalls, 1); assert.equal(identityCalls, phase === 'busy' ? 0 : 1);
      refusing = false;
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' });
      assert.equal(fires, 1); assert.equal(busyCalls, 3); assert.equal(identityCalls, phase === 'busy' ? 1 : 2);
      const cold = await new DiscoveryStateStore(storage.paths).read(now);
      assert.equal(cold.lastRunId, 'explicit-retry'); assert.equal(cold.todayRunCount, 2);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    } finally { await scheduler.stop(); }
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
    assert.equal(fires, 1);
  }
});

