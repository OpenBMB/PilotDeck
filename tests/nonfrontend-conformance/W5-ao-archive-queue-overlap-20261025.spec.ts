import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }; }

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-archive-queue-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const plans = new DiscoveryPlanStore(paths), cycles = new WorkCycleStore(paths);
  const workspace = { runId: 'original-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  const events: Record<string, unknown>[] = [], disposals: unknown[][] = [], clears: string[] = [];
  let cleanup: () => Promise<void> = async () => {};
  const makeService = () => new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
      async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No apply business effect is authorized by this fixture'); },
      async disposeWorkspace(...args) { disposals.push(args); await cleanup(); } },
    state: { async clearActiveWorkCycleId(root) { clears.push(root); } } });
  await cycles.create(workspace, workspace.runId, 'cycle-1', new Date('2026-10-25T00:00:00Z'));
  await cycles.addPlan('cycle-1', 'plan-1');
  await plans.upsert({ id: 'plan-1', title: 'Original plan', status: 'completed', createdAt: '2026-10-25T00:00:00Z',
    summary: '', rationale: '', dedupeKey: 'plan-1', sourceRunId: workspace.runId, planFilePath: 'plans/plan-1.md', workCycleId: 'cycle-1' });
  const state = async () => ({ cycle: await new WorkCycleStore(paths).getRecord('cycle-1'), plan: await new DiscoveryPlanStore(paths).getRecord('plan-1') });
  return { projectKey, paths, workspace, events, disposals, clears, makeService, state,
    setCleanup(value: typeof cleanup) { cleanup = value; } };
}

test('W5 AO queue-first archive refuses applying and preserves original native records without cleanup', async () => {
  const f = await fixture(), service = f.makeService();
  const queued = await service.queueCycleApply('project', 'cycle-1');
  const before = await Promise.all([snapshot(f.paths.cycleIndexFile), snapshot(f.paths.planIndexFile)]);
  await assert.rejects(f.makeService().archiveCycle('project', 'cycle-1'), error => (error as { code?: string }).code === 'INVALID_STATE');
  assert.deepEqual(await Promise.all([snapshot(f.paths.cycleIndexFile), snapshot(f.paths.planIndexFile)]), before);
  assert.deepEqual(f.events.map(event => event.runId), [queued.executionToken]);
  assert.equal((await f.state()).cycle?.status, 'applying'); assert.equal((await f.state()).plan?.status, 'completed');
  assert.deepEqual(f.disposals, []); assert.deepEqual(f.clears, []);
});

test('W5 AO archive-first held cleanup permits queue then archives original applying cycle and ignores later completed finalize', async t => {
  const f = await fixture(), entered = deferred(), release = deferred();
  f.setCleanup(async () => { entered.resolve(); await release.promise; });
  const archive = f.makeService().archiveCycle('project', 'cycle-1');
  const observed = Promise.allSettled([archive]);
  try {
    await entered.promise;
    assert.equal((await f.state()).cycle?.status, 'active');
    assert.equal((await f.state()).plan?.status, 'completed');
    const queued = await f.makeService().queueCycleApply('project', 'cycle-1');
    assert.equal(queued.cycle.status, 'applying'); assert.equal(queued.projectRoot, f.projectKey);
    assert.equal((await f.state()).cycle?.status, 'applying');
    assert.deepEqual(f.events.map(event => ({ runId: event.runId, status: event.status, sourceId: event.sourceId })),
      [{ runId: queued.executionToken, status: 'queued', sourceId: 'cycle-1' }]);
    assert.deepEqual(f.disposals, [[f.workspace.strategy, f.workspace.cwd, f.projectKey]]); assert.deepEqual(f.clears, []);
    release.resolve(); assert.deepEqual(await archive, { archived: true });
    const archived = await f.state(); assert.equal(archived.cycle?.status, 'archived'); assert.equal(archived.plan?.status, 'archived');
    assert.deepEqual(f.clears, [f.projectKey]);
    const beforeFinalize = await Promise.all([snapshot(f.paths.cycleIndexFile), snapshot(f.paths.planIndexFile)]);
    const finalized = await f.makeService().updateCycleExecution('project', 'cycle-1', { status: 'completed', executionToken: queued.executionToken });
    assert.equal(finalized.cycle.status, 'archived');
    assert.deepEqual(await Promise.all([snapshot(f.paths.cycleIndexFile), snapshot(f.paths.planIndexFile)]), beforeFinalize);
    assert.equal(f.events.length, 1); assert.equal(f.disposals.length, 1); assert.equal(f.clears.length, 1);
    t.diagnostic(JSON.stringify({ queuedToken: queued.executionToken, queueAcknowledged: 'applying', archiveAcknowledged: true,
      finalCycle: finalized.cycle.status, finalPlan: archived.plan?.status, businessApplyCalls: 0 }));
  } finally { release.resolve(); await observed; }
});
