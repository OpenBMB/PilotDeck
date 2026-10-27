import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }; }

for (const lateStatus of ['completed', 'failed'] as const) {
  test(`W5 AO stale ${lateStatus} token settles a newer queued native cycle without token fencing`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-stale-finalize-'));
    const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths), state = new DiscoveryStateStore(paths);
    const now = new Date('2026-10-25T00:00:00Z');
    const workspace = { runId: 'original-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
    await cycles.create(workspace, workspace.runId, 'cycle-1', now); await cycles.addPlan('cycle-1', 'plan-1');
    await plans.upsert({ id: 'plan-1', title: 'Original plan', status: 'completed', createdAt: now.toISOString(),
      summary: '', rationale: '', dedupeKey: 'original', sourceRunId: workspace.runId, planFilePath: 'plans/plan-1.md', workCycleId: 'cycle-1' });
    await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'cycle-1', todayRunCount: 4, lastRunId: 'unrelated-run' });
    const events: Record<string, unknown>[] = [], disposals: unknown[][] = [], clears: string[] = [];
    const makeService = () => new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
      paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
      sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
      events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
        async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
      workspace: { async applyWorktreeChanges() { assert.fail('No business apply authorized in this fixture'); },
        async disposeWorkspace(...args) { disposals.push(args); } },
      state: { async clearActiveWorkCycleId(root) { assert.equal(root, projectKey); clears.push(root); await state.clearActiveWorkCycleId(now); } } });
    const first = await makeService().queueCycleApply('project', 'cycle-1');
    assert.equal((await makeService().updateCycleExecution('project', 'cycle-1', { status: 'failed', executionToken: first.executionToken })).cycle.status, 'active');
    assert.equal((await state.read(now)).activeWorkCycleId, 'cycle-1');
    const second = await makeService().queueCycleApply('project', 'cycle-1');
    assert.notEqual(second.executionToken, first.executionToken);
    assert.deepEqual(events.map(event => event.runId), [first.executionToken, second.executionToken]);
    const before = await state.read(now), beforeFiles = await Promise.all([snapshot(paths.planIndexFile), snapshot(paths.stateFile)]);
    const late = await makeService().updateCycleExecution('project', 'cycle-1', { status: lateStatus, executionToken: first.executionToken });
    assert.equal(late.cycle.status, lateStatus === 'completed' ? 'applied' : 'active');
    if (lateStatus === 'completed') {
      assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan-1'))?.status, 'archived');
      assert.deepEqual(await new DiscoveryStateStore(paths).read(now), { ...before, activeWorkCycleId: undefined });
      assert.deepEqual(disposals, [[workspace.strategy, workspace.cwd, projectKey]]); assert.deepEqual(clears, [projectKey]);
      const terminalFiles = await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]);
      assert.equal((await makeService().updateCycleExecution('project', 'cycle-1', { status: 'result_unknown', executionToken: second.executionToken })).cycle.status, 'applied');
      assert.deepEqual(await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]), terminalFiles);
    } else {
      assert.deepEqual(await Promise.all([snapshot(paths.planIndexFile), snapshot(paths.stateFile)]), beforeFiles);
      assert.deepEqual(disposals, []); assert.deepEqual(clears, []);
      const third = await makeService().queueCycleApply('project', 'cycle-1');
      assert.notEqual(third.executionToken, second.executionToken); assert.notEqual(third.executionToken, first.executionToken);
      assert.equal((await new WorkCycleStore(paths).getRecord('cycle-1'))?.status, 'applying');
      assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan-1'))?.status, 'completed');
      assert.equal((await new DiscoveryStateStore(paths).read(now)).activeWorkCycleId, 'cycle-1');
      assert.equal(events.length, 3);
    }
    assert.equal(events.length, lateStatus === 'completed' ? 2 : 3);
    t.diagnostic(JSON.stringify({ lateStatus, originalToken: first.executionToken, newerToken: second.executionToken,
      lateAcknowledgement: late.cycle.status, coldCycle: (await new WorkCycleStore(paths).getRecord('cycle-1'))?.status,
      coldPlan: (await new DiscoveryPlanStore(paths).getRecord('plan-1'))?.status, queuedTokens: events.length,
      disposals: disposals.length, clears: clears.length, physicalApplyCalls: 0,
      interpretation: 'Characterization; execution-token fencing policy requires owner disposition' }));
  });
}
