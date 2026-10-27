import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }
async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }

test('W5 AO overlapping completed finalizations both enter cleanup before either native cycle settlement', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-finalize-overlap-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths), state = new DiscoveryStateStore(paths);
  const now = new Date('2026-10-25T03:00:00Z');
  const workspace = { runId: 'original-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  await cycles.create(workspace, workspace.runId, 'original-cycle', now);
  await cycles.addPlan('original-cycle', 'original-plan');
  await plans.upsert({ id: 'original-plan', title: 'Original', status: 'completed', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'original', sourceRunId: workspace.runId,
    planFilePath: 'plans/original-plan.md', workCycleId: 'original-cycle' });
  await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'original-cycle', todayRunCount: 4, lastRunId: 'retained-run' });
  const entered = [gate(), gate()], release = [gate(), gate()];
  const events: unknown[] = [], disposals: unknown[][] = [], clears: string[] = [];
  const makeService = () => new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
      async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No business apply in this fixture'); },
      async disposeWorkspace(...args) {
        const index = disposals.length; disposals.push(args); assert.ok(index < 2);
        entered[index].resolve(); await release[index].promise;
      } },
    state: { async clearActiveWorkCycleId(root) { assert.equal(root, projectKey); clears.push(root); await state.clearActiveWorkCycleId(now); } } });
  const firstService = makeService(), secondService = makeService();
  const queued = await firstService.queueCycleApply('project', 'original-cycle');
  const before = await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]);
  const first = firstService.updateCycleExecution('project', 'original-cycle', { status: 'completed', executionToken: queued.executionToken });
  const outcomes: Promise<unknown>[] = [first];
  try {
    await entered[0].promise;
    const second = secondService.updateCycleExecution('project', 'original-cycle', { status: 'completed', executionToken: queued.executionToken });
    outcomes.push(second);
    await entered[1].promise;
    assert.equal(disposals.length, 2); assert.equal(clears.length, 0); assert.equal(events.length, 1);
    assert.deepEqual(await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]), before);
    assert.equal((await new WorkCycleStore(paths).getRecord('original-cycle'))?.status, 'applying');
    release[1].resolve();
    assert.equal((await second).cycle.status, 'applied');
    assert.equal((await new WorkCycleStore(paths).getRecord('original-cycle'))?.status, 'applied');
    assert.equal((await new DiscoveryPlanStore(paths).getRecord('original-plan'))?.status, 'archived');
    assert.equal(clears.length, 1);
    release[0].resolve();
    assert.equal((await first).cycle.status, 'applied');
    assert.equal(clears.length, 2);
    assert.deepEqual(disposals, [[workspace.strategy, workspace.cwd, projectKey], [workspace.strategy, workspace.cwd, projectKey]]);
    const coldState = await new DiscoveryStateStore(paths).read(now);
    assert.equal(coldState.activeWorkCycleId, undefined); assert.equal(coldState.todayRunCount, 4); assert.equal(coldState.lastRunId, 'retained-run');
    const terminal = await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]);
    assert.equal((await makeService().updateCycleExecution('project', 'original-cycle', { status: 'completed', executionToken: queued.executionToken })).cycle.status, 'applied');
    assert.deepEqual(await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]), terminal);
    assert.equal(disposals.length, 2); assert.equal(clears.length, 2); assert.equal(events.length, 1);
    t.diagnostic(JSON.stringify({ sameToken: true, concurrentFinalizations: 2, cleanupEntriesBeforeSettlement: 2,
      disposalCalls: disposals.length, stateClearCalls: clears.length, queuedEvents: events.length,
      finalCycle: 'applied', finalPlan: 'archived', sequentialDuplicateWrites: 0, physicalApplyCalls: 0 }));
  } finally { for (const item of release) item.resolve(); await Promise.allSettled(outcomes); }
});

test('W5 AO held failed finalization snapshot restores active after completed cleanup and plan archival', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-finalize-stale-read-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths), state = new DiscoveryStateStore(paths);
  const now = new Date('2026-10-25T03:00:00Z');
  const workspace = { runId: 'original-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  await cycles.create(workspace, workspace.runId, 'original-cycle', now); await cycles.addPlan('original-cycle', 'original-plan');
  await plans.upsert({ id: 'original-plan', title: 'Original', status: 'completed', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'original', sourceRunId: workspace.runId,
    planFilePath: 'plans/original-plan.md', workCycleId: 'original-cycle' });
  await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'original-cycle', todayRunCount: 4 });
  let events = 0, disposals = 0, clears = 0;
  const makeService = () => new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory() { return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent() { events++; }, async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No business apply in this fixture'); },
      async disposeWorkspace(strategy, cwd, root) { assert.deepEqual([strategy, cwd, root], [workspace.strategy, workspace.cwd, projectKey]); disposals++; } },
    state: { async clearActiveWorkCycleId(root) { assert.equal(root, projectKey); clears++; await state.clearActiveWorkCycleId(now); } } });
  const queued = await makeService().queueCycleApply('project', 'original-cycle');
  const entered = gate(), release = gate(), nativeRead = WorkCycleStore.prototype.readIndex;
  let reads = 0;
  WorkCycleStore.prototype.readIndex = async function () {
    const original = await nativeRead.call(this);
    if (++reads === 1) {
      assert.equal(original.cycles[0].status, 'applying'); entered.resolve(); await release.promise;
    }
    return original;
  };
  const failing = makeService().updateCycleExecution('project', 'original-cycle', { status: 'failed', executionToken: queued.executionToken });
  const observed = Promise.allSettled([failing]);
  try {
    await entered.promise;
    const completed = await makeService().updateCycleExecution('project', 'original-cycle', { status: 'completed', executionToken: queued.executionToken });
    assert.equal(completed.cycle.status, 'applied');
    assert.equal((await new WorkCycleStore(paths).getRecord('original-cycle'))?.status, 'applied');
    assert.equal((await new DiscoveryPlanStore(paths).getRecord('original-plan'))?.status, 'archived');
    assert.equal((await new DiscoveryStateStore(paths).read(now)).activeWorkCycleId, undefined);
    const settledPlanAndState = await Promise.all([snapshot(paths.planIndexFile), snapshot(paths.stateFile)]);
    release.resolve();
    assert.equal((await failing).cycle.status, 'active');
    assert.equal((await new WorkCycleStore(paths).getRecord('original-cycle'))?.status, 'active');
    assert.deepEqual(await Promise.all([snapshot(paths.planIndexFile), snapshot(paths.stateFile)]), settledPlanAndState);
    assert.equal(disposals, 1); assert.equal(clears, 1); assert.equal(events, 1);
    await assert.rejects(makeService().queueCycleApply('project', 'original-cycle'), error => (error as { code?: string }).code === 'INVALID_STATE');
    assert.equal(disposals, 1); assert.equal(clears, 1); assert.equal(events, 1);
    t.diagnostic(JSON.stringify({ heldNativeSnapshot: 'applying', completedAcknowledgment: 'applied',
      laterFailedAcknowledgment: 'active', coldCycle: 'active', coldPlan: 'archived', activePointer: null,
      disposals, clears, events, businessApplyCalls: 0, explicitRequeue: 'INVALID_STATE' }));
  } finally { release.resolve(); await observed; WorkCycleStore.prototype.readIndex = nativeRead; }
});
