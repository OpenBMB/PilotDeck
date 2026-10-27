import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plan-service-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const plans = new DiscoveryPlanStore(paths), cycles = new WorkCycleStore(paths);
  const workspace = { runId: 'source-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  const disposal: unknown[][] = [], clears: string[] = [], events: Record<string, unknown>[] = [];
  let eventError: unknown, refuseEvent = false, sessionError = false;
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { if (sessionError) throw new Error('session-list-refusal'); return { sessions: [] }; } },
    activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) {
      assert.equal(root, projectKey); events.push(event); if (refuseEvent) throw eventError;
    }, async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('Service does not execute apply'); },
      async disposeWorkspace(...args) { disposal.push(args); } },
    state: { async clearActiveWorkCycleId(root) { clears.push(root); } } });
  await cycles.create(workspace, 'source-run', 'cycle-1', new Date('2026-10-24T00:00:00Z'));
  await cycles.addPlan('cycle-1', 'plan-1');
  const body = await plans.writePlanMarkdown('plan-1', '  # Original plan\n\nOriginal content.\n');
  await plans.upsert({ id: 'plan-1', title: 'Original plan', status: 'completed',
    createdAt: '2026-10-24T00:00:00Z', summary: 'Original summary', rationale: '', dedupeKey: 'plan-1',
    sourceRunId: 'source-run', planFilePath: body, workCycleId: 'cycle-1' });
  return { service, plans, cycles, paths, projectKey, workspace, disposal, clears, events,
    refuseEvent(error: unknown) { eventError = error; refuseEvent = true; }, refuseSessions() { sessionError = true; } };
}

test('W5 native AO plan service overview report and queue/finalize retain one cycle and archive linked plan', async () => {
  const f = await fixture();
  f.refuseSessions();
  const overview = await f.service.getPlansOverview('project');
  assert.equal(overview.plans.length, 1); assert.equal(overview.plans[0].content, '# Original plan\n\nOriginal content.');
  assert.equal(overview.plans[0].workspace?.cwd, f.workspace.cwd);
  assert.deepEqual(await f.service.readReport('project', 'plan-1'), { content: '' });
  await mkdir(f.paths.reportsDir, { recursive: true });
  await writeFile(join(f.paths.reportsDir, 'source-run.md'), '# Inferred report\n');
  assert.deepEqual(await f.service.readReport('project', 'plan-1'), { content: '# Inferred report\n' });
  await writeFile(join(f.paths.reportsDir, 'explicit.md'), '# Explicit report\n');
  await f.plans.updateStatus('plan-1', { reportFilePath: join(f.paths.reportsDir, 'explicit.md') });
  assert.deepEqual(await f.service.readReport('project', 'plan-1'), { content: '# Explicit report\n' });
  await assert.rejects(f.service.readReport('project', 'missing'), error => (error as { code?: string }).code === 'NOT_FOUND');
  const queued = await f.service.queueCycleApply('project', 'cycle-1');
  assert.equal(queued.cycle.status, 'applying'); assert.equal(queued.projectRoot, f.projectKey);
  assert.equal(f.events.length, 1); assert.equal(f.events[0].runId, queued.executionToken);
  assert.equal(f.events[0].status, 'queued'); assert.equal(f.disposal.length, 0);
  await assert.rejects(f.service.queueCycleApply('project', 'cycle-1'), error => (error as { code?: string }).code === 'INVALID_STATE');
  await assert.rejects(f.service.archiveCycle('project', 'cycle-1'), error => (error as { code?: string }).code === 'INVALID_STATE');
  assert.equal((await f.service.getCyclesOverview('project')).cycles[0].status, 'applying');
  const finalized = await f.service.updateCycleExecution('project', 'cycle-1', { status: 'completed', executionToken: queued.executionToken });
  assert.equal(finalized.cycle.status, 'applied');
  assert.equal((await f.plans.getRecord('plan-1'))?.status, 'archived');
  assert.equal((await f.service.readStore('project')).plans[0].status, 'archived');
  assert.deepEqual(f.disposal, [[f.workspace.strategy, f.workspace.cwd, f.projectKey]]);
  assert.deepEqual(f.clears, [f.projectKey]);
});

test('W5 native AO queue event refusal retains original reason and committed applying state without replay', async () => {
  const f = await fixture(), refusal = new Error('queued-event-refused'); f.refuseEvent(refusal);
  await assert.rejects(f.service.queueCycleApply('project', 'cycle-1'), error => error === refusal);
  assert.equal((await f.cycles.getRecord('cycle-1'))?.status, 'applying');
  assert.equal((await f.plans.getRecord('plan-1'))?.status, 'completed');
  assert.equal(f.events.length, 1); assert.deepEqual(f.disposal, []); assert.deepEqual(f.clears, []);
  await assert.rejects(f.service.queueCycleApply('project', 'cycle-1'), error => (error as { code?: string }).code === 'INVALID_STATE');
  assert.equal(f.events.length, 1);
  await f.service.updateCycleExecution('project', 'cycle-1', { status: 'result_unknown' });
  assert.equal((await f.cycles.getRecord('cycle-1'))?.status, 'result_unknown');
  await assert.rejects(f.service.queueCycleApply('project', 'cycle-1'), error => (error as { code?: string }).code === 'INVALID_STATE');
  assert.deepEqual(f.disposal, []); assert.deepEqual(f.clears, []);
});

test('W5 native AO plan service finalize uses admitted status through asynchronous project resolution', async t => {
  const f = await fixture();
  await f.service.queueCycleApply('project', 'cycle-1');
  const input = { status: 'completed' }, pending = f.service.updateCycleExecution('project', 'cycle-1', input);
  input.status = 'result_unknown'; await pending;
  const cycle = await f.cycles.getRecord('cycle-1'), plan = await f.plans.getRecord('plan-1');
  assert.equal(f.events.length, 1);
  t.diagnostic(JSON.stringify({ admittedStatus: 'completed', cycleStatus: cycle?.status,
    planStatus: plan?.status, disposals: f.disposal.length, clears: f.clears.length }));
  assert.equal(cycle?.status, 'applied', 'Finalize must retain originally admitted completion status');
});

test('W5 native AO plan service malformed report index preserves read failure identity', async () => {
  const f = await fixture();
  await writeFile(f.paths.planIndexFile, '{ malformed');
  const bytes = await readFile(f.paths.planIndexFile);
  const outcome = await f.service.readReport('project', 'plan-1').then(value => ({ value }), error => ({ error }));
  assert.ok((await readFile(f.paths.planIndexFile)).equals(bytes));
  assert.equal(f.events.length, 0); assert.deepEqual(f.disposal, []); assert.deepEqual(f.clears, []);
  assert.ok('error' in outcome); assert.ok(outcome.error instanceof Error);
  assert.notEqual((outcome.error as Error & { code?: string }).code, 'NOT_FOUND', 'Corrupt original index cannot be represented as absent plan');
});

test('W5 repaired AO report lookup distinguishes missing index from malformed JSON', async () => {
  const f = await fixture();
  await writeFile(f.paths.planIndexFile, '{ malformed');
  await assert.rejects(f.service.readReport('project', 'plan-1'), SyntaxError);
  await unlink(f.paths.planIndexFile);
  await assert.rejects(f.service.readReport('project', 'plan-1'), error => (error as { code?: string }).code === 'NOT_FOUND');
  assert.deepEqual(await f.service.readStore('project'), { version: 1, plans: [] });
  assert.equal(f.events.length, 0); assert.deepEqual(f.disposal, []); assert.deepEqual(f.clears, []);
});

test('W5 repaired AO finalize status getter refusal retains reason without changing native cycle', async () => {
  const f = await fixture(), refusal = new Error('status-input-refused');
  await f.service.queueCycleApply('project', 'cycle-1');
  const before = await readFile(f.paths.cycleIndexFile);
  const input = { get status(): string { throw refusal; } };
  await assert.rejects(f.service.updateCycleExecution('project', 'cycle-1', input), error => error === refusal);
  assert.ok((await readFile(f.paths.cycleIndexFile)).equals(before));
  assert.equal((await f.cycles.getRecord('cycle-1'))?.status, 'applying');
  assert.equal((await f.plans.getRecord('plan-1'))?.status, 'completed');
  assert.equal(f.events.length, 1); assert.deepEqual(f.disposal, []); assert.deepEqual(f.clears, []);
});
