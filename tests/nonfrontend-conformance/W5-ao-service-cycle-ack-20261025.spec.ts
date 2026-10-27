import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

for (const mode of ['queue', 'archive', 'finalize'] as const) {
  test(`W5 AO service ${mode} refuses missing original native cycle acknowledgement before linked plan or state cleanup`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-cycle-ack-'));
    const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths);
    const workspace = { runId: 'original-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
    await cycles.create(workspace, workspace.runId, 'cycle-1', new Date('2026-10-25T00:00:00Z'));
    await cycles.addPlan('cycle-1', 'plan-1');
    await plans.upsert({ id: 'plan-1', title: 'Original plan', status: 'completed', createdAt: '2026-10-25T00:00:00Z',
      summary: '', rationale: '', dedupeKey: 'plan-1', sourceRunId: workspace.runId, planFilePath: 'plans/plan-1.md', workCycleId: 'cycle-1' });
    const events: Record<string, unknown>[] = [], disposals: unknown[][] = [], clears: string[] = [];
    const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
      paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
      sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
      events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
        async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
      workspace: { async applyWorktreeChanges() { assert.fail('Service does not execute apply'); },
        async disposeWorkspace(...args) { disposals.push(args); } },
      state: { async clearActiveWorkCycleId(root) { clears.push(root); } } });
    if (mode === 'finalize') await service.queueCycleApply('project', 'cycle-1');
    const planBefore = { bytes: await readFile(paths.planIndexFile), mtime: (await stat(paths.planIndexFile)).mtimeMs };
    const update = WorkCycleStore.prototype.updateStatus;
    let missingAcknowledgements = 0;
    WorkCycleStore.prototype.updateStatus = async function (...args) {
      assert.equal(args[0], 'cycle-1');
      assert.equal(args[1], mode === 'queue' ? 'applying' : mode === 'archive' ? 'archived' : 'applied');
      const index = await cycles.readIndex(); assert.equal(index.cycles.length, 1);
      await cycles.writeIndex({ ...index, cycles: [] });
      const actual = await update.apply(this, args);
      assert.equal(actual, undefined); missingAcknowledgements++;
      return actual;
    };
    try {
      const invoke = () => mode === 'queue' ? service.queueCycleApply('project', 'cycle-1')
        : mode === 'archive' ? service.archiveCycle('project', 'cycle-1')
        : service.updateCycleExecution('project', 'cycle-1', { status: 'completed' });
      await assert.rejects(invoke(), error => {
        assert.equal((error as { code?: string }).code, 'RESULT_UNKNOWN');
        assert.equal((error as Error).message, mode === 'queue' ? 'Work cycle disappeared while queueing apply'
          : mode === 'archive' ? 'Work cycle disappeared during archive' : 'Work cycle disappeared while finalizing apply');
        return true;
      });
    } finally { WorkCycleStore.prototype.updateStatus = update; }
    assert.equal(missingAcknowledgements, 1);
    assert.equal(await new WorkCycleStore(paths).getRecord('cycle-1'), undefined);
    const cycleAfter = { bytes: await readFile(paths.cycleIndexFile), mtime: (await stat(paths.cycleIndexFile)).mtimeMs };
    assert.deepEqual({ bytes: await readFile(paths.planIndexFile), mtime: (await stat(paths.planIndexFile)).mtimeMs }, planBefore);
    assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan-1'))?.status, 'completed');
    assert.equal(events.length, mode === 'finalize' ? 1 : 0);
    assert.deepEqual(disposals, mode === 'queue' ? [] : [[workspace.strategy, workspace.cwd, projectKey]]);
    assert.deepEqual(clears, []);
    const retry = () => mode === 'queue' ? service.queueCycleApply('project', 'cycle-1')
      : mode === 'archive' ? service.archiveCycle('project', 'cycle-1')
      : service.updateCycleExecution('project', 'cycle-1', { status: 'completed' });
    await assert.rejects(retry(), error => (error as { code?: string }).code === 'NOT_FOUND');
    assert.deepEqual({ bytes: await readFile(paths.cycleIndexFile), mtime: (await stat(paths.cycleIndexFile)).mtimeMs }, cycleAfter);
    assert.equal(events.length, mode === 'finalize' ? 1 : 0); assert.deepEqual(clears, []);
    assert.equal(disposals.length, mode === 'queue' ? 0 : 1);
  });
}
