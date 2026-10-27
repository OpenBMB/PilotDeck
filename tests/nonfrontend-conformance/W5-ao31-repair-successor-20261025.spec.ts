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

function turn() { return new Promise<void>(resolve => setImmediate(resolve)); }

test('W5 AO31 repaired held scheduler start orders original archive cleanup after budget commit', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(), clearCalled = deferred();
  const read = f.storage.stateStore.read.bind(f.storage.stateStore);
  let reads = 0;
  f.storage.stateStore.read = async at => {
    const original = await read(at);
    if (++reads === 3) { entered.resolve(); await release.promise; }
    return original;
  };
  const clear = f.cleanupState.clearActiveWorkCycleId.bind(f.cleanupState);
  f.cleanupState.clearActiveWorkCycleId = async at => { clearCalled.resolve(); return clear(at); };
  const tick = f.scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
  let archive: Promise<unknown> | undefined;
  try {
    await entered.promise;
    archive = f.service.archiveCycle('project', 'target');
    await clearCalled.promise; await turn();
    assert.equal((await f.state.read(f.now)).todayRunCount, 0);
    release.resolve();
    assert.deepEqual(await tick, { outcome: 'fired' });
    assert.deepEqual(await archive, { archived: true });
    const cold = await f.state.read(f.now);
    assert.equal(cold.activeWorkCycleId, undefined); assert.equal(cold.todayRunCount, 1);
    assert.equal(cold.lastRunId, 'admitted-1'); assert.equal(f.fires(), 1);
    assert.equal((await f.storage.cycleStore.getRecord('target'))?.status, 'archived');
    assert.equal((await f.storage.planStore.getRecord('target-plan'))?.status, 'archived');
    assert.deepEqual(await f.scheduler.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
  } finally { release.resolve(); await observed; await archive; await f.scheduler.stop(); }
  assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
});

test('W5 AO31 repaired archive held clear preserves scheduler daily budget one', async t => {
  assert.equal(process.env.W5_ASSERT_DAILY_BUDGET, '1');
  const f = await fixture(), entered = deferred(), release = deferred(), startCalled = deferred();
  const read = f.cleanupState.read.bind(f.cleanupState);
  f.cleanupState.read = async at => { const original = await read(at); entered.resolve(); await release.promise; return original; };
  const start = f.storage.stateStore.markFireStarted.bind(f.storage.stateStore);
  f.storage.stateStore.markFireStarted = async (id, at) => { startCalled.resolve(); return start(id, at); };
  const archive = f.service.archiveCycle('project', 'target'), archived = Promise.allSettled([archive]);
  let tick: Promise<unknown> | undefined, observed: Promise<unknown> | undefined;
  try {
    await entered.promise;
    tick = f.scheduler.runTickOnce(); observed = Promise.allSettled([tick]);
    await startCalled.promise; await turn();
    assert.equal(f.fires(), 0); assert.equal((await f.state.read(f.now)).todayRunCount, 0);
    release.resolve(); assert.deepEqual(await archive, { archived: true });
    assert.deepEqual(await tick, { outcome: 'fired' });
    const cold = await f.state.read(f.now);
    assert.equal(cold.activeWorkCycleId, undefined); assert.equal(cold.todayRunCount, 1);
    assert.equal(cold.lastRunId, 'admitted-1'); assert.equal(cold.lastFireStartedAt, f.now.toISOString());
    assert.equal(cold.lastFireCompletedAt, f.now.toISOString());
    assert.deepEqual(await f.scheduler.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
    assert.equal(f.fires(), 1); assert.equal(f.disposals.length, 1); assert.equal(f.clears.length, 1);
    t.diagnostic(JSON.stringify({ configuredDailyBudget: 1, actualSchedulerFires: f.fires(), persistedCount: cold.todayRunCount,
      selectedEnv: { W5_ASSERT_DAILY_BUDGET: process.env.W5_ASSERT_DAILY_BUDGET }, realGatewayCalls: 0 }));
  } finally { release.resolve(); await archived; await observed; await f.scheduler.stop(); }
  assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
});

test('W5 AO31 native mutation queue preserves all mutators and releases after exact failure', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const read = f.state.read.bind(f.state);
  let held = false;
  f.state.read = async at => {
    const original = await read(at);
    if (!held) { held = true; entered.resolve(); await release.promise; }
    return original;
  };
  const first = f.state.markFireStarted('one', f.now);
  await entered.promise;
  const pending = [
    f.cleanupState.setDormant(f.now),
    f.cleanupState.setActiveWorkCycleId('other', f.now),
    f.cleanupState.markFireCompleted({ outcome: 'failed', runId: 'one', now: f.now }),
    f.cleanupState.clearDormant(f.now),
    f.cleanupState.clearActiveWorkCycleId(f.now),
    f.cleanupState.markFireStarted('two', f.now),
  ];
  release.resolve(); await first; await Promise.all(pending);
  const cold = await read(f.now);
  assert.equal(cold.todayRunCount, 2); assert.equal(cold.consecutiveFailures, 1);
  assert.equal(cold.activeWorkCycleId, undefined); assert.equal(cold.dormant, undefined);
  const failure = new Error('exact mutation read failure');
  let failed = false;
  f.state.read = async at => { if (!failed) { failed = true; throw failure; } return read(at); };
  const rejected = f.state.markFireStarted('failed', f.now);
  const recovered = f.cleanupState.markFireStarted('three', f.now);
  await assert.rejects(rejected, error => error === failure);
  assert.equal((await recovered).todayRunCount, 3);
  assert.equal((await read(f.now)).lastRunId, 'three');
  await f.scheduler.stop();
});

