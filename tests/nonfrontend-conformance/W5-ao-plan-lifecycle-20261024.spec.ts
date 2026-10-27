import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plan-lifecycle-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const plans = new DiscoveryPlanStore(paths), cycles = new WorkCycleStore(paths);
  const workspace = { runId: 'run-1', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  const disposals: unknown[][] = [], clears: string[] = [], events: Record<string, unknown>[] = [];
  let refuseCleanup = false;
  const createService = () => new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
      async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('Service cannot execute apply'); },
      async disposeWorkspace(...args) { disposals.push(args); if (refuseCleanup) throw new Error('dispose-refused'); } },
    state: { async clearActiveWorkCycleId(root) { clears.push(root); if (refuseCleanup) throw new Error('clear-refused'); } } });
  const service = createService();
  await cycles.create(workspace, 'run-1', 'cycle-1', new Date('2026-10-24T00:00:00Z'));
  await cycles.addPlan('cycle-1', 'plan-1');
  await plans.upsert({ id: 'plan-1', title: 'Plan one', status: 'completed', createdAt: '2026-10-24T00:00:00Z',
    summary: '', rationale: '', dedupeKey: 'plan-1', sourceRunId: 'run-1', planFilePath: 'plans/plan-1.md', workCycleId: 'cycle-1' });
  return { home, projectKey, paths, workspace, plans, cycles, service, createService, disposals, clears, events,
    refuseCleanup() { refuseCleanup = true; } };
}

test('W5 native AO queue missing cycle workspace and completed plan refusals preserve original indexes', async () => {
  const f = await fixture();
  async function unchangedReject(cycle: string, code: string) {
    const before = await Promise.all([readFile(f.paths.cycleIndexFile), readFile(f.paths.planIndexFile)]);
    await assert.rejects(f.service.queueCycleApply('project', cycle), error => (error as { code?: string }).code === code);
    const after = await Promise.all([readFile(f.paths.cycleIndexFile), readFile(f.paths.planIndexFile)]);
    assert.ok(after.every((bytes, i) => bytes.equals(before[i])));
    assert.deepEqual(f.events, []); assert.deepEqual(f.disposals, []); assert.deepEqual(f.clears, []);
  }
  await unchangedReject('missing', 'NOT_FOUND');
  await f.cycles.create({ ...f.workspace, cwd: '' }, 'run-empty', 'empty-workspace', new Date());
  await unchangedReject('empty-workspace', 'MISSING_WORKSPACE');
  await f.plans.updateStatus('plan-1', { status: 'ready' });
  await unchangedReject('cycle-1', 'INVALID_STATE');
  assert.equal((await f.cycles.getRecord('cycle-1'))?.status, 'active');
});

test('W5 native AO archive retains linked plan scope after best effort workspace and state refusals', async () => {
  const f = await fixture();
  await f.cycles.create({ ...f.workspace, cwd: join(f.home, 'other-workspace') }, 'run-other', 'cycle-other', new Date());
  await f.cycles.addPlan('cycle-other', 'plan-other');
  await f.plans.upsert({ id: 'plan-other', title: 'Other plan', status: 'ready', createdAt: '2026-10-24T00:00:00Z',
    summary: '', rationale: '', dedupeKey: 'plan-other', sourceRunId: 'run-other', planFilePath: 'plans/plan-other.md', workCycleId: 'cycle-other' });
  const otherCycle = await f.cycles.getRecord('cycle-other'), otherPlan = await f.plans.getRecord('plan-other');
  f.refuseCleanup();
  assert.deepEqual(await f.service.archiveCycle('project', 'cycle-1'), { archived: true });
  assert.equal((await new WorkCycleStore(f.paths).getRecord('cycle-1'))?.status, 'archived');
  assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('plan-1'))?.status, 'archived');
  assert.deepEqual(await f.cycles.getRecord('cycle-other'), otherCycle);
  assert.deepEqual(await f.plans.getRecord('plan-other'), otherPlan);
  assert.deepEqual(f.disposals, [[f.workspace.strategy, f.workspace.cwd, f.projectKey]]);
  assert.deepEqual(f.clears, [f.projectKey]); assert.deepEqual(f.events, []);
});

test('W5 native AO failed finalize permits explicit retry and duplicate completed finalize has no repeated cleanup', async () => {
  const f = await fixture();
  await f.service.queueCycleApply('project', 'cycle-1');
  assert.equal((await f.service.updateCycleExecution('project', 'cycle-1', { status: 'failed' })).cycle.status, 'active');
  assert.equal((await f.plans.getRecord('plan-1'))?.status, 'completed');
  assert.deepEqual(f.disposals, []); assert.deepEqual(f.clears, []);
  const retry = await f.service.queueCycleApply('project', 'cycle-1');
  assert.equal(f.events.length, 2); assert.notEqual(f.events[0].runId, retry.executionToken);
  assert.equal((await f.service.updateCycleExecution('project', 'cycle-1', { status: 'completed' })).cycle.status, 'applied');
  const cycleBytes = await readFile(f.paths.cycleIndexFile), planBytes = await readFile(f.paths.planIndexFile);
  assert.equal((await f.service.updateCycleExecution('project', 'cycle-1', { status: 'completed' })).cycle.status, 'applied');
  assert.ok((await readFile(f.paths.cycleIndexFile)).equals(cycleBytes));
  assert.ok((await readFile(f.paths.planIndexFile)).equals(planBytes));
  assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('plan-1'))?.status, 'archived');
  assert.deepEqual(f.disposals, [[f.workspace.strategy, f.workspace.cwd, f.projectKey]]);
  assert.deepEqual(f.clears, [f.projectKey]); assert.equal(f.events.length, 2);
});

test('W5 native AO concurrent queue admissions publish at most one applying token for an active cycle', async t => {
  const f = await fixture(), readIndex = WorkCycleStore.prototype.readIndex;
  let arrivals = 0, open!: () => void, enter!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const admitted = new Promise<void>(resolve => { open = resolve; });
  WorkCycleStore.prototype.readIndex = async function () {
    const index = await readIndex.call(this);
    if (++arrivals === 1) {
      assert.equal(index.cycles.find(cycle => cycle.id === 'cycle-1')?.status, 'active');
      enter();
      await admitted;
    }
    return index;
  };
  let outcomes: Awaited<ReturnType<typeof Promise.allSettled>> = [];
  try {
    const pending = Promise.allSettled([
      f.service.queueCycleApply('project', 'cycle-1'),
      f.createService().queueCycleApply('project', 'cycle-1'),
    ]);
    await entered;
    open();
    outcomes = await pending;
  } finally {
    open(); WorkCycleStore.prototype.readIndex = readIndex;
  }
  const fulfilled = outcomes.filter(result => result.status === 'fulfilled');
  assert.equal((await new WorkCycleStore(f.paths).getRecord('cycle-1'))?.status, 'applying');
  assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('plan-1'))?.status, 'completed');
  assert.deepEqual(f.disposals, []); assert.deepEqual(f.clears, []);
  assert.ok(f.events.every(event => event.kind === 'cycle-apply' && event.status === 'queued'));
  t.diagnostic(JSON.stringify({ outcomes: outcomes.map(result => result.status), events: f.events.length,
    tokens: f.events.map(event => event.runId), disposals: f.disposals.length }));
  assert.equal(fulfilled.length, 1, 'Only one caller can transition the original active cycle into applying');
  assert.equal(f.events.length, 1, 'Only one apply token can be published for that transition');
  const rejected = outcomes.filter(result => result.status === 'rejected');
  assert.equal(rejected.length, 1);
  assert.equal((rejected[0] as PromiseRejectedResult).reason.code, 'INVALID_STATE');
});

test('W5 native AO plan and report body reads distinguish missing files from real directory read failures', async () => {
  const f = await fixture();
  await f.plans.updateStatus('plan-1', { reportFilePath: join(f.home, 'missing-report.md') });
  const missing = await f.service.getPlansOverview('project');
  assert.equal(missing.plans.length, 1); assert.equal(missing.plans[0].content, '');
  assert.deepEqual(await f.service.readReport('project', 'plan-1'), { content: '' });
  const directory = join(f.home, 'body-is-directory'); await mkdir(directory);
  await f.plans.updateStatus('plan-1', { reportFilePath: directory });
  const beforeReport = await readFile(f.paths.planIndexFile);
  await assert.rejects(f.service.readReport('project', 'plan-1'), error => (error as { code?: string }).code === 'EISDIR');
  assert.ok((await readFile(f.paths.planIndexFile)).equals(beforeReport));
  const record = await f.plans.getRecord('plan-1'); assert.ok(record);
  await f.plans.upsert({ ...record, planFilePath: directory });
  const beforeOverview = await readFile(f.paths.planIndexFile), cycleBytes = await readFile(f.paths.cycleIndexFile);
  await assert.rejects(f.service.getPlansOverview('project'), error => (error as { code?: string }).code === 'EISDIR');
  assert.ok((await readFile(f.paths.planIndexFile)).equals(beforeOverview));
  assert.ok((await readFile(f.paths.cycleIndexFile)).equals(cycleBytes));
  assert.deepEqual(f.events, []); assert.deepEqual(f.disposals, []); assert.deepEqual(f.clears, []);
});

for (const mode of ['finalize', 'archive'] as const) {
  test(`W5 native AO ${mode} explicit retry completes linked plan archival after original plan write refusal`, async t => {
    const unrecovered: string[] = [];
    for (const reason of [new Error('linked-plan-write-refused'), undefined]) {
      const f = await fixture();
      if (mode === 'finalize') await f.service.queueCycleApply('project', 'cycle-1');
      const updateStatus = DiscoveryPlanStore.prototype.updateStatus;
      let attempts = 0;
      DiscoveryPlanStore.prototype.updateStatus = async function (...args) {
        if (args[0] === 'plan-1' && args[1].status === 'archived') { attempts++; throw reason; }
        return updateStatus.apply(this, args);
      };
      const invoke = () => mode === 'finalize'
        ? f.service.updateCycleExecution('project', 'cycle-1', { status: 'completed' })
        : f.service.archiveCycle('project', 'cycle-1');
      let rejected = false, caught: unknown;
      try { await invoke(); } catch (error) { rejected = true; caught = error; }
      finally { DiscoveryPlanStore.prototype.updateStatus = updateStatus; }
      assert.equal(rejected, true); assert.equal(caught, reason); assert.equal(attempts, 1);
      const committedStatus = mode === 'finalize' ? 'applied' : 'archived';
      assert.equal((await f.cycles.getRecord('cycle-1'))?.status, committedStatus);
      assert.equal((await f.plans.getRecord('plan-1'))?.status, 'completed');
      assert.equal(f.disposals.length, 1); assert.deepEqual(f.clears, []);
      await invoke();
      const after = await new DiscoveryPlanStore(f.paths).getRecord('plan-1');
      assert.equal((await new WorkCycleStore(f.paths).getRecord('cycle-1'))?.status, committedStatus);
      assert.equal(f.events.length, mode === 'finalize' ? 1 : 0);
      const label = reason instanceof Error ? 'Error' : 'undefined';
      t.diagnostic(JSON.stringify({ mode, reason: label, firstRejected: rejected, cycleStatus: committedStatus,
        linkedPlanAfterRetry: after?.status, disposals: f.disposals.length, clears: f.clears.length }));
      if (after?.status !== 'archived') unrecovered.push(label);
    }
    assert.deepEqual(unrecovered, [], 'Explicit retry cannot report terminal cycle success while linked archival remains incomplete');
  });
}

for (const mode of ['finalize', 'archive'] as const) {
  test(`W5 native AO ${mode} refuses terminal success when native linked plan archival acknowledges no record`, async t => {
    const f = await fixture();
    if (mode === 'finalize') await f.service.queueCycleApply('project', 'cycle-1');
    const updateStatus = DiscoveryPlanStore.prototype.updateStatus;
    let acknowledgements = 0;
    DiscoveryPlanStore.prototype.updateStatus = async function (...args) {
      if (args[0] === 'plan-1' && args[1].status === 'archived') {
        const index = await f.plans.readIndex();
        await f.plans.writeIndex({ ...index, plans: index.plans.filter(plan => plan.id !== 'plan-1') });
        const actual = await updateStatus.apply(this, args);
        assert.equal(actual, undefined); acknowledgements++;
        return actual;
      }
      return updateStatus.apply(this, args);
    };
    let succeeded = false, error: unknown;
    try {
      if (mode === 'finalize') await f.service.updateCycleExecution('project', 'cycle-1', { status: 'completed' });
      else await f.service.archiveCycle('project', 'cycle-1');
      succeeded = true;
    } catch (reason) { error = reason; }
    finally { DiscoveryPlanStore.prototype.updateStatus = updateStatus; }
    assert.equal(acknowledgements, 1);
    assert.equal(await new DiscoveryPlanStore(f.paths).getRecord('plan-1'), undefined);
    assert.equal((await new WorkCycleStore(f.paths).getRecord('cycle-1'))?.status, mode === 'finalize' ? 'applied' : 'archived');
    t.diagnostic(JSON.stringify({ mode, succeeded, nativeMissingAcknowledgements: acknowledgements,
      planPresent: false, disposals: f.disposals.length, clears: f.clears.length,
      errorCode: (error as { code?: string } | undefined)?.code }));
    assert.equal(succeeded, false, 'Missing native linked-plan acknowledgement cannot certify completed archival');
    assert.equal((error as { code?: string }).code, 'RESULT_UNKNOWN');
  });
}
