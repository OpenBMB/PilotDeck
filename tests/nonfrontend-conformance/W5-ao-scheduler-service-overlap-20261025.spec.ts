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

test('W5 actual AO scheduler held start restores a cycle pointer cleared by original archive service', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const read = f.storage.stateStore.read.bind(f.storage.stateStore);
  let reads = 0;
  f.storage.stateStore.read = async at => {
    const original = await read(at);
    if (++reads === 2) { assert.equal(existsSync(f.storage.paths.discoveryLockFile), true); entered.resolve(); await release.promise; }
    return original;
  };
  const tick = f.scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
  try {
    await entered.promise;
    assert.deepEqual(await f.service.archiveCycle('project', 'target'), { archived: true });
    assert.equal((await f.state.read(f.now)).activeWorkCycleId, undefined);
    release.resolve(); assert.deepEqual(await tick, { outcome: 'fired' });
    const cold = await f.state.read(f.now);
    assert.equal(cold.activeWorkCycleId, 'target'); assert.equal(cold.todayRunCount, 1);
    assert.equal(cold.lastRunId, 'admitted-1'); assert.equal((await f.storage.cycleStore.getRecord('target'))?.status, 'archived');
    assert.equal((await f.storage.planStore.getRecord('target-plan'))?.status, 'archived');
    assert.equal(f.fires(), 1); assert.equal(f.disposals.length, 1); assert.equal(f.clears.length, 1); assert.deepEqual(f.events, []);
    assert.deepEqual(await f.scheduler.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
  } finally { release.resolve(); await observed; await f.scheduler.stop(); }
  assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
});

test('W5 actual AO archive held clear overwrites scheduler budget and admits a second controlled fire under daily budget one', async t => {
  const f = await fixture(), entered = deferred(), release = deferred(), fireEntered = deferred(), fireRelease = deferred();
  const read = f.cleanupState.read.bind(f.cleanupState);
  f.cleanupState.read = async at => { const original = await read(at); entered.resolve(); await release.promise; return original; };
  f.setFireHook(async () => { fireEntered.resolve(); await fireRelease.promise; });
  const archive = f.service.archiveCycle('project', 'target'), archived = Promise.allSettled([archive]);
  let tick: Promise<unknown> | undefined, observed: Promise<unknown> | undefined;
  try {
    await entered.promise;
    tick = f.scheduler.runTickOnce(); observed = Promise.allSettled([tick]);
    await fireEntered.promise;
    assert.equal((await f.state.read(f.now)).todayRunCount, 1); assert.equal(f.fires(), 1);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), true);
    release.resolve(); assert.deepEqual(await archive, { archived: true });
    const overwritten = await f.state.read(f.now);
    assert.equal(overwritten.todayRunCount, 0); assert.equal(overwritten.lastRunId, 'previous-run');
    assert.equal(overwritten.lastFireStartedAt, undefined); assert.equal(overwritten.activeWorkCycleId, undefined);
    fireRelease.resolve(); assert.deepEqual(await tick, { outcome: 'fired' });
    assert.equal((await f.state.read(f.now)).todayRunCount, 0); assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    assert.deepEqual(await f.scheduler.runTickOnce(), { outcome: 'fired' });
    const cold = await f.state.read(f.now); assert.equal(cold.todayRunCount, 1); assert.equal(cold.lastRunId, 'admitted-2');
    assert.equal(f.fires(), 2);
    assert.deepEqual(await f.scheduler.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
    assert.equal(f.disposals.length, 1); assert.equal(f.clears.length, 1); assert.deepEqual(f.events, []);
    assert.equal((await f.storage.cycleStore.getRecord('target'))?.status, 'archived');
    assert.equal((await f.storage.planStore.getRecord('target-plan'))?.status, 'archived');
    t.diagnostic(JSON.stringify({ configuredDailyBudget: 1, actualSchedulerFires: f.fires(), persistedCount: cold.todayRunCount,
      realGatewayCalls: 0, lastRunId: cold.lastRunId }));
  } finally { release.resolve(); fireRelease.resolve(); await archived; await observed; await f.scheduler.stop(); }
  assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
  if (process.env.W5_ASSERT_DAILY_BUDGET === '1') {
    assert.ok(f.fires() <= 1, 'Concurrent archive cleanup must not let dailyBudget=1 admit two scheduler fires');
  }
});
