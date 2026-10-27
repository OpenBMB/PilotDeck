import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

const snapshot = async (file: string) => ({ bytes: await readFile(file), mtime: (await stat(file)).mtimeMs });

test('W5 AO public service partial linked-plan finalize preserves applied cycle and refuses retry until explicit index restoration', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-service-partial-finalize-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const plans = new DiscoveryPlanStore(paths), cycles = new WorkCycleStore(paths), state = new DiscoveryStateStore(paths);
  const now = new Date('2026-10-25T00:00:00Z');
  const workspace = { runId: 'original-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  await cycles.create(workspace, workspace.runId, 'cycle', now);
  await cycles.addPlan('cycle', 'plan');
  await plans.upsert({ id: 'plan', title: 'Original', status: 'completed', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'plan', sourceRunId: workspace.runId, planFilePath: 'plans/plan.md', workCycleId: 'cycle' });
  await state.setActiveWorkCycleId('cycle', now);
  const events: Record<string, unknown>[] = [], disposals: unknown[][] = [], clears: string[] = [];
  const createService = () => new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
      async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('Service does not execute business apply'); },
      async disposeWorkspace(...args) { disposals.push(args); } },
    state: { async clearActiveWorkCycleId(root) { clears.push(root); await state.clearActiveWorkCycleId(now); } } });
  const service = createService(), queued = await service.queueCycleApply('project', 'cycle');
  const originalPlan = await snapshot(paths.planIndexFile), originalState = await snapshot(paths.stateFile);
  const prefix = '{"schemaVersion":1,"plans":[';
  const refusal = Object.assign(new Error('original linked-plan partial write refusal'), { code: 'EIO' });
  const nativeWrite = fs.promises.writeFile;
  let partialWrites = 0;
  const mock = t.mock.method(fs.promises, 'writeFile', (async (...args: Parameters<typeof fs.promises.writeFile>) => {
    if (String(args[0]) === paths.planIndexFile) {
      partialWrites++;
      await nativeWrite(paths.planIndexFile, prefix);
      throw refusal;
    }
    return nativeWrite(...args);
  }) as typeof fs.promises.writeFile);
  syncBuiltinESMExports();
  try {
    await assert.rejects(service.updateCycleExecution('project', 'cycle', { status: 'completed', executionToken: queued.executionToken }), error => error === refusal);
  } finally { mock.mock.restore(); syncBuiltinESMExports(); }
  assert.equal(partialWrites, 1);
  assert.equal((await new WorkCycleStore(paths).getRecord('cycle'))?.status, 'applied');
  assert.deepEqual(disposals, [[workspace.strategy, workspace.cwd, projectKey]]);
  assert.deepEqual(clears, []); assert.equal(events.length, 1);
  assert.deepEqual(await snapshot(paths.stateFile), originalState);
  assert.equal((await state.read(now)).activeWorkCycleId, 'cycle');
  const damaged = await snapshot(paths.planIndexFile), applied = await snapshot(paths.cycleIndexFile);
  assert.equal(damaged.bytes.toString(), prefix);
  await assert.rejects(new DiscoveryPlanStore(paths).readIndex(), error => error instanceof Error && error.cause instanceof SyntaxError);
  const fresh = createService();
  await assert.rejects(fresh.updateCycleExecution('project', 'cycle', { status: 'completed' }), SyntaxError);
  await assert.rejects(fresh.queueCycleApply('project', 'cycle'), error => (error as { code?: string }).code === 'INVALID_STATE');
  assert.deepEqual(await snapshot(paths.planIndexFile), damaged);
  assert.deepEqual(await snapshot(paths.cycleIndexFile), applied);
  assert.deepEqual(await snapshot(paths.stateFile), originalState);
  assert.equal(disposals.length, 1); assert.equal(events.length, 1); assert.deepEqual(clears, []);

  // Explicit external restoration permits metadata completion; no business apply is replayed.
  await writeFile(paths.planIndexFile, originalPlan.bytes);
  assert.equal((await fresh.updateCycleExecution('project', 'cycle', { status: 'completed' })).cycle.status, 'applied');
  assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan'))?.status, 'archived');
  assert.equal((await state.read(now)).activeWorkCycleId, undefined);
  assert.deepEqual(clears, [projectKey]); assert.equal(disposals.length, 1); assert.equal(events.length, 1);
  const finalPlan = await snapshot(paths.planIndexFile), finalState = await snapshot(paths.stateFile);
  await fresh.updateCycleExecution('project', 'cycle', { status: 'completed' });
  assert.deepEqual(await snapshot(paths.planIndexFile), finalPlan);
  assert.deepEqual(await snapshot(paths.stateFile), finalState);
  assert.deepEqual(await snapshot(paths.cycleIndexFile), applied);
  assert.equal(disposals.length, 1); assert.equal(clears.length, 1); assert.equal(events.length, 1);
  t.diagnostic(JSON.stringify({ partialWrites, originalErrorPreserved: true, cycleAfterRefusal: 'applied',
    coldPlan: 'parse-refusal', statePointerUntilRestoration: 'cycle', explicitExternalRestoration: true,
    finalPlan: 'archived', disposals: 1, clears: 1, queuedEvents: 1, businessApplies: 0 }));
});
