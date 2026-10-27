import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

for (const mode of ['archive', 'finalize'] as const) {
  test(`W5 AO service ${mode} native state cleanup clears only the target original active cycle pointer`, async t => {
    for (const selected of ['target', 'other', 'none']) {
      assert.ok(process.env.W5_ARTIFACT_ROOT);
      const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-service-state-scope-'));
      const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
      const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths), state = new DiscoveryStateStore(paths);
      const now = new Date('2026-10-25T00:00:00Z');
      const workspace = { runId: 'target-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'target-workspace'), projectKey, metadata: {} };
      for (const id of ['target', 'other']) {
        await cycles.create({ ...workspace, runId: id + '-run', cwd: join(home, id + '-workspace') }, id + '-run', id, now);
        await cycles.addPlan(id, id + '-plan');
        await plans.upsert({ id: id + '-plan', title: id, status: 'completed', createdAt: now.toISOString(),
          summary: '', rationale: '', dedupeKey: id, sourceRunId: id + '-run', planFilePath: 'plans/' + id + '-plan.md', workCycleId: id });
      }
      await state.write({ ...defaultDiscoveryState(now), todayRunCount: 4, consecutiveFailures: 2,
        lastRunId: 'unrelated-observation', dormant: { since: now.toISOString(), lastBaselineAt: now.toISOString() },
        ...(selected === 'none' ? {} : { activeWorkCycleId: selected }) });
      const stateBefore = await state.read(now), stateBytes = await readFile(paths.stateFile), stateMtime = (await stat(paths.stateFile)).mtimeMs;
      const otherCycle = await cycles.getRecord('other'), otherPlan = await plans.getRecord('other-plan');
      const disposals: unknown[][] = [], clears: string[] = [], events: Record<string, unknown>[] = [];
      const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
        paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
        sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
        events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
          async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
        workspace: { async applyWorktreeChanges() { assert.fail('Service does not execute apply'); },
          async disposeWorkspace(...args) { disposals.push(args); } },
        state: { async clearActiveWorkCycleId(root, expectedCycleId) {
          assert.equal(root, projectKey); assert.equal(expectedCycleId, 'target'); clears.push(root);
          await new DiscoveryStateStore(paths).clearActiveWorkCycleId(now, expectedCycleId);
        } } });
      if (mode === 'archive') assert.deepEqual(await service.archiveCycle('project', 'target'), { archived: true });
      else {
        const queued = await service.queueCycleApply('project', 'target');
        assert.equal((await service.updateCycleExecution('project', 'target', { status: 'completed', executionToken: queued.executionToken })).cycle.status, 'applied');
      }
      const expectedState = selected === 'target' ? { ...stateBefore, activeWorkCycleId: undefined } : stateBefore;
      const coldState = await new DiscoveryStateStore(paths).read(now);
      assert.deepEqual(coldState, expectedState); assert.equal(coldState.activeWorkCycleId, selected === 'other' ? 'other' : undefined);
      if (selected !== 'target') {
        assert.deepEqual(await readFile(paths.stateFile), stateBytes); assert.equal((await stat(paths.stateFile)).mtimeMs, stateMtime);
      }
      assert.deepEqual(await new WorkCycleStore(paths).getRecord('other'), otherCycle);
      assert.deepEqual(await new DiscoveryPlanStore(paths).getRecord('other-plan'), otherPlan);
      assert.equal((await cycles.getRecord('target'))?.status, mode === 'archive' ? 'archived' : 'applied');
      assert.equal((await plans.getRecord('target-plan'))?.status, 'archived');
      assert.deepEqual(disposals, [['snapshot-copy', join(home, 'target-workspace'), projectKey]]);
      assert.deepEqual(clears, [projectKey]); assert.equal(events.length, mode === 'archive' ? 0 : 1);
      t.diagnostic(JSON.stringify({ mode, selectedActiveCycle: selected, resultingActiveCycle: coldState.activeWorkCycleId ?? null,
        otherCycleStatus: otherCycle?.status, otherPlanStatus: otherPlan?.status, physicalDisposal: false }));
    }
  });
}
