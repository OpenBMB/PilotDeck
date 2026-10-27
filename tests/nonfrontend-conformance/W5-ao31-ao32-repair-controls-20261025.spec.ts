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
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-scheduler-service-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const state = new DiscoveryStateStore(storage.paths), cleanupState = new DiscoveryStateStore(storage.paths);
  const now = new Date('2026-10-25T04:00:00Z');
  await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'target', lastRunId: 'previous-run' });
  const workspace = { runId: 'target-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  await storage.cycleStore.create(workspace, 'target-run', 'target', now);
  await storage.cycleStore.addPlan('target', 'target-plan');
  await storage.planStore.upsert({ id: 'target-plan', title: 'Original plan', status: 'completed', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'target-plan', sourceRunId: 'target-run', planFilePath: 'plans/target-plan.md', workCycleId: 'target' });
  const disposals: unknown[][] = [], clears: string[] = [], events: unknown[] = [];
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => storage.paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(...args) { events.push(args); }, async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No business apply'); }, async disposeWorkspace(...args) { disposals.push(args); } },
    state: { async clearActiveWorkCycleId(root) { assert.equal(root, projectKey); clears.push(root); await cleanupState.clearActiveWorkCycleId(now); } } });
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
  let fires = 0, identities = 0;
  let fireHook: () => Promise<void> = async () => {};
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now), now: () => now,
    uuid: () => 'admitted-' + ++identities, isSessionInFlight: () => false, logger: { info() {}, warn() {} },
    fire: { async run(input: { runId: string; startedAt: Date }) {
      fires++; assert.equal(existsSync(storage.paths.discoveryLockFile), true);
      await fireHook();
      await state.markFireCompleted({ outcome: 'executed', runId: input.runId, now });
      return { outcome: 'executed' };
    } } as unknown as DiscoveryFire });
  return { storage, state, cleanupState, now, service, scheduler, disposals, clears, events,
    fires: () => fires, setFireHook(hook: typeof fireHook) { fireHook = hook; } };
}

import './W5-ao-state-normalization-20261025.spec.js';
import { DEFAULT_MAX_PLANS_PER_CYCLE } from '../../src/always-on/config/parseAlwaysOnConfig.js';

for (const reason of ['dormant_no_signal', 'cycle_full', 'project_disabled'] as const) {
  test('W5 AO32 revalidated ' + reason + ' releases native lock without consuming budget', async () => {
    const f = await fixture(), entered = deferred(), release = deferred();
    const read = f.storage.stateStore.read.bind(f.storage.stateStore); let reads = 0;
    f.storage.stateStore.read = async at => {
      if (++reads === 2) {
        assert.equal(existsSync(f.storage.paths.discoveryLockFile), true);
        entered.resolve(); await release.promise;
      }
      return read(at);
    };
    const tick = f.scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
    try {
      await entered.promise;
      if (reason === 'dormant_no_signal') await f.state.setDormant(f.now);
      if (reason === 'cycle_full') {
        for (let i = 1; i < DEFAULT_MAX_PLANS_PER_CYCLE; i++) await f.storage.cycleStore.addPlan('target', 'extra-' + i);
      }
      if (reason === 'project_disabled') {
        // Stop waits for the admitted tick; release it only after the stop flag is set.
        const stopping = f.scheduler.stop(); release.resolve(); await stopping;
      } else release.resolve();
      assert.deepEqual(await tick, { outcome: 'blocked', reason });
      assert.equal(f.fires(), 0); assert.equal((await f.state.read(f.now)).todayRunCount, 0);
    } finally { release.resolve(); await observed; await f.scheduler.stop(); }
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
  });
}

test('W5 AO32 fresh under-lock read failure drains stop and releases native lock', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(), failure = new Error('locked read failed');
  const read = f.storage.stateStore.read.bind(f.storage.stateStore); let reads = 0;
  f.storage.stateStore.read = async at => {
    if (++reads === 2) { entered.resolve(); await release.promise; throw failure; }
    return read(at);
  };
  const tick = f.scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
  await entered.promise;
  let stopped = false; const stopping = f.scheduler.stop().then(() => { stopped = true; });
  await turn(); assert.equal(stopped, false); assert.equal(existsSync(f.storage.paths.discoveryLockFile), true);
  release.resolve(); await assert.rejects(tick, /locked read failed/); await observed; await stopping;
  assert.equal(existsSync(f.storage.paths.discoveryLockFile), false); assert.equal(f.fires(), 0);
  assert.equal((await f.state.read(f.now)).todayRunCount, 0);
});
function turn() { return new Promise<void>(resolve => setImmediate(resolve)); }

