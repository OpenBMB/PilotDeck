import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }

for (const mode of ['finalize', 'archive'] as const) {
  test(`W5 AO ${mode} native state cleanup refusal leaves pointer and explicit retry has distinct cleanup admission`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    for (const reason of [new Error('Original state cleanup write refused'), undefined]) {
      const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, `ao-${mode}-state-retry-`));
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
      const originalState = await snapshot(paths.stateFile);
      const caught: unknown[] = []; let disposals = 0, clears = 0, events = 0, writeAttempts = 0;
      const makeService = (): DiscoveryPlanService => new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
        paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
        sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
        events: { async appendRunEvent() { events++; }, async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
        workspace: { async applyWorktreeChanges() { assert.fail('No business apply in this fixture'); },
          async disposeWorkspace(...args) { assert.deepEqual(args, [workspace.strategy, workspace.cwd, projectKey]); disposals++; } },
        state: { async clearActiveWorkCycleId(root) {
          assert.equal(root, projectKey); clears++;
          try { await state.clearActiveWorkCycleId(now); } catch (error) { caught.push(error); throw error; }
        } } });
      const service = makeService();
      const queued = mode === 'finalize' ? await service.queueCycleApply('project', 'original-cycle') : undefined;
      const invoke = (current: DiscoveryPlanService) => mode === 'finalize'
        ? current.updateCycleExecution('project', 'original-cycle', { status: 'completed', executionToken: queued!.executionToken })
        : current.archiveCycle('project', 'original-cycle');
      const nativeWrite = fs.promises.writeFile;
      fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
        if (String(args[0]) === paths.stateFile) { writeAttempts++; throw reason; }
        return nativeWrite(...args);
      }) as typeof fs.promises.writeFile;
      syncBuiltinESMExports();
      try {
        const first = await invoke(service);
        if ('cycle' in first) assert.equal(first.cycle.status, 'applied'); else assert.equal(first.archived, true);
        assert.equal(caught.length, 1); assert.equal(caught[0], reason);
        assert.equal(writeAttempts, 1); assert.equal(clears, 1); assert.equal(disposals, 1);
        assert.equal((await new WorkCycleStore(paths).getRecord('original-cycle'))?.status, mode === 'finalize' ? 'applied' : 'archived');
        assert.equal((await new DiscoveryPlanStore(paths).getRecord('original-plan'))?.status, 'archived');
        assert.deepEqual(await snapshot(paths.stateFile), originalState);
      } finally { fs.promises.writeFile = nativeWrite; syncBuiltinESMExports(); }
      const terminal = await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]);
      await invoke(makeService());
      const cold = await new DiscoveryStateStore(paths).read(now);
      assert.equal(cold.todayRunCount, 4); assert.equal(cold.lastRunId, 'retained-run');
      assert.equal(events, mode === 'finalize' ? 1 : 0); assert.equal(writeAttempts, 1); assert.equal(caught.length, 1);
      if (mode === 'finalize') {
        assert.equal(clears, 1); assert.equal(disposals, 1); assert.equal(cold.activeWorkCycleId, 'original-cycle');
        assert.deepEqual(await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile), snapshot(paths.stateFile)]), terminal);
        await assert.rejects(makeService().queueCycleApply('project', 'original-cycle'), error => (error as { code?: string }).code === 'INVALID_STATE');
        await state.clearActiveWorkCycleId(now);
        assert.equal((await new DiscoveryStateStore(paths).read(now)).activeWorkCycleId, undefined);
      } else {
        assert.equal(clears, 2); assert.equal(disposals, 2); assert.equal(cold.activeWorkCycleId, undefined);
        assert.deepEqual(await snapshot(paths.planIndexFile), terminal[1]);
      }
      t.diagnostic(JSON.stringify({ mode, reason: reason === undefined ? 'undefined' : 'original Error', firstAcknowledged: true,
        failedNativeWrites: writeAttempts, cleanupCallsAfterRetry: clears, disposalCallsAfterRetry: disposals,
        pointerAfterRetry: cold.activeWorkCycleId ?? null, events, explicitDirectClearRequired: mode === 'finalize',
        boundary: 'Controlled prewrite refusal in original native StateStore clear;no OS EIO,physical disposal,Gateway or business apply' }));
    }
  });
}
