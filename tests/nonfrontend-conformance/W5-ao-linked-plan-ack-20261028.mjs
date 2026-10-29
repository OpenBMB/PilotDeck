import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const load = file => import(pathToFileURL(join(process.env.W5_CANDIDATE_ROOT, 'src', file)));
const { resolveAlwaysOnPaths } = await load('always-on/storage/AlwaysOnPaths.js');
const { DiscoveryPlanStore } = await load('always-on/storage/DiscoveryPlanStore.js');
const { WorkCycleStore } = await load('always-on/storage/WorkCycleStore.js');
const { DiscoveryStateStore } = await load('always-on/storage/DiscoveryStateStore.js');
const { DiscoveryPlanService } = await load('always-on/web/DiscoveryPlanService.js');
const now = new Date('2026-10-28T00:00:00Z');

async function fixture(mode) {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, `linked-${mode}-`));
  const projectKey = join(home, 'project');
  await mkdir(projectKey);
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const plans = new DiscoveryPlanStore(paths), cycles = new WorkCycleStore(paths);
  const state = new DiscoveryStateStore(paths);
  const workspace = { runId: 'seed', strategy: 'snapshot-copy', cwd: join(home, 'workspace'), projectKey, metadata: {} };
  await cycles.create(workspace, 'seed', 'cycle', now);
  await cycles.addPlan('cycle', 'plan');
  await plans.upsert({ id: 'plan', title: 'Original', status: 'completed', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'original', sourceRunId: 'seed', planFilePath: 'plans/plan.md', workCycleId: 'cycle' });
  await state.setActiveWorkCycleId('cycle', now);
  const disposals = [], clears = [], events = [];
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory() { return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) { events.push(event); }, async appendRunLog() {},
      async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No apply dispatch'); },
      async disposeWorkspace(...args) { disposals.push(args); } },
    state: { async clearActiveWorkCycleId(root, id) { clears.push(id); await state.clearActiveWorkCycleId(now, id); } } });
  const token = mode === 'finalize' ? (await service.queueCycleApply('project', 'cycle')).executionToken : undefined;
  const invoke = () => mode === 'finalize'
    ? service.updateCycleExecution('project', 'cycle', { status: 'completed', executionToken: token })
    : service.archiveCycle('project', 'cycle');
  return { paths, plans, cycles, state, service, invoke, disposals, clears, events,
    terminal: mode === 'finalize' ? 'applied' : 'archived' };
}

for (const mode of ['archive', 'finalize']) {
  for (const boundary of ['during-write', 'before-read']) {
    test(`AO30 ${mode} missing linked plan ${boundary} remains unknown on cold retry`, async t => {
      const f = await fixture(mode);
      const remove = async () => {
        const index = await f.plans.readIndex();
        await f.plans.writeIndex({ ...index, plans: index.plans.filter(plan => plan.id !== 'plan') });
      };
      const update = DiscoveryPlanStore.prototype.updateStatus;
      let missingAcks = 0;
      if (boundary === 'before-read') await remove();
      else DiscoveryPlanStore.prototype.updateStatus = async function (...args) {
        if (args[0] === 'plan' && args[1].status === 'archived') {
          await remove();
          const result = await update.apply(this, args);
          assert.equal(result, undefined); missingAcks++;
          return result;
        }
        return update.apply(this, args);
      };
      try {
        await assert.rejects(f.invoke(), error => error.code === 'RESULT_UNKNOWN');
      } finally { DiscoveryPlanStore.prototype.updateStatus = update; }
      assert.equal(missingAcks, boundary === 'during-write' ? 1 : 0);
      assert.equal((await new WorkCycleStore(f.paths).getRecord('cycle')).status, f.terminal);
      assert.deepEqual((await f.cycles.getRecord('cycle')).planIds, ['plan']);
      assert.equal(await new DiscoveryPlanStore(f.paths).getRecord('plan'), undefined);
      assert.equal((await f.state.read(now)).activeWorkCycleId, 'cycle');
      assert.deepEqual(f.clears, []);
      const cycleBytes = await readFile(f.paths.cycleIndexFile), planBytes = await readFile(f.paths.planIndexFile);
      await assert.rejects(f.invoke(), error => error.code === 'RESULT_UNKNOWN');
      assert.ok((await readFile(f.paths.planIndexFile)).equals(planBytes));
      if (mode === 'finalize') assert.ok((await readFile(f.paths.cycleIndexFile)).equals(cycleBytes));
      assert.deepEqual(f.clears, []);
      assert.equal(f.events.length, mode === 'finalize' ? 1 : 0);
      t.diagnostic(JSON.stringify({ mode, boundary, missingAcks, cycleStatus: f.terminal,
        activePointerRetained: true, coldRetry: 'RESULT_UNKNOWN', businessDispatches: 0 }));
    });
  }

  test(`AO30 ${mode} original write refusal preserves identity and explicit retry completes once`, async () => {
    const f = await fixture(mode), original = new Error('Original plan write refused');
    const update = DiscoveryPlanStore.prototype.updateStatus;
    DiscoveryPlanStore.prototype.updateStatus = async function (...args) {
      if (args[0] === 'plan' && args[1].status === 'archived') throw original;
      return update.apply(this, args);
    };
    try { await assert.rejects(f.invoke(), error => error === original); }
    finally { DiscoveryPlanStore.prototype.updateStatus = update; }
    assert.equal((await f.cycles.getRecord('cycle')).status, f.terminal);
    assert.equal((await f.plans.getRecord('plan')).status, 'completed');
    assert.deepEqual(f.clears, []);
    await f.invoke();
    assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('plan')).status, 'archived');
    assert.equal((await f.state.read(now)).activeWorkCycleId, undefined);
    const before = await readFile(f.paths.planIndexFile);
    await f.invoke();
    assert.ok((await readFile(f.paths.planIndexFile)).equals(before));
    assert.equal(f.events.length, mode === 'finalize' ? 1 : 0);
  });
}
