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

for (const mode of ['finalize', 'archive'] as const) {
  test(`W5 native AO ${mode} explicit retry completes linked plan archival after original plan write refusal`, async t => {
    const unrecovered: string[] = [];
    for (const reason of [new Error('linked-plan-write-refused'), undefined]) {
      const f = await fixture();
      const queued = mode === 'finalize' ? await f.service.queueCycleApply('project', 'cycle-1') : undefined;
      const updateStatus = DiscoveryPlanStore.prototype.updateStatus;
      let attempts = 0;
      DiscoveryPlanStore.prototype.updateStatus = async function (...args) {
        if (args[0] === 'plan-1' && args[1].status === 'archived') { attempts++; throw reason; }
        return updateStatus.apply(this, args);
      };
      const invoke = () => mode === 'finalize'
        ? f.service.updateCycleExecution('project', 'cycle-1', { status: 'completed', executionToken: queued?.executionToken })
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
  test(`W5 native AO ${mode} accepts terminal absence when native linked plan disappears during archival`, async t => {
    const f = await fixture();
    const queued = mode === 'finalize' ? await f.service.queueCycleApply('project', 'cycle-1') : undefined;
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
      if (mode === 'finalize') await f.service.updateCycleExecution('project', 'cycle-1', { status: 'completed', executionToken: queued?.executionToken });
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
    assert.equal(succeeded, true, 'Concurrent deletion satisfies terminal absence for the linked plan');
    assert.equal(error, undefined);
  });
}
