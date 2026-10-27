import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }; }

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-session-projection-'));
  const project = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: project });
  const calls: unknown[] = [], effects: string[] = [], active = new Set<string>();
  let list: () => Promise<{ sessions: Array<Record<string, unknown>> }> = async () => ({ sessions: [] });
  const plans = [
    { id: 'live', status: 'executing', executionStatus: 'running', executionSessionId: 'session-live', workCycleId: 'cycle' },
    { id: 'failed', status: 'failed', executionStatus: 'failed', executionSessionId: 'session-failed' },
    { id: 'archived', status: 'archived', executionStatus: 'running', executionSessionId: 'session-archived' },
  ].map(plan => ({ ...plan, title: plan.id, summary: 'Stored summary', rationale: '', dedupeKey: plan.id,
    sourceRunId: 'parent', createdAt: '2026-10-24T00:00:00Z', updatedAt: '2026-10-24T01:00:00Z',
    executionStartedAt: '2026-10-24T02:00:00Z', executionLastActivityAt: '2026-10-24T03:00:00Z',
    latestSummary: 'Stored latest', planFilePath: 'plans/body.md' }));
  const files = [paths.planIndexFile, paths.cycleIndexFile, join(paths.plansDir, 'body.md')];
  for (const file of files) await mkdir(dirname(file), { recursive: true });
  await writeFile(files[0], JSON.stringify({ schemaVersion: 1, plans }));
  await writeFile(files[1], JSON.stringify({ schemaVersion: 1, cycles: [{ id: 'cycle', status: 'active',
    projectKey: project, planIds: ['live'], createdAt: '2026-10-24T00:00:00Z',
    workspace: { runId: 'parent', strategy: 'snapshot-copy', cwd: join(home, 'workspace') } }] }));
  await writeFile(files[2], '  Original body\n');
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return project; } },
    sessions: { async getSessions(...args) { calls.push(args); return list(); } },
    activity: { isSessionActive(id) { calls.push(['active', id]); return active.has(id); } },
    events: { async appendRunEvent() { effects.push('event'); }, async appendRunLog() { effects.push('log'); },
      async appendRunLogEvent() { effects.push('log-event'); }, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { effects.push('apply'); return { applied: true }; },
      async disposeWorkspace() { effects.push('dispose'); } },
    state: { async clearActiveWorkCycleId() { effects.push('clear'); } },
  });
  return { paths, files, service, calls, effects, active, workspaceCwd: join(home, 'workspace'),
    setList(value: typeof list) { list = value; } };
}

test('W5 AO overview session Error and undefined refusal return stored running state until explicit successful query', async () => {
  const f = await fixture(), before = await Promise.all(f.files.map(snapshot));
  for (const reason of [new Error('session catalog refused'), undefined]) {
    f.calls.length = 0;
    f.setList(async () => { throw reason; });
    const overview = await f.service.getPlansOverview('project');
    assert.deepEqual(Object.keys(overview), ['plans']);
    const live = overview.plans.find(plan => plan.id === 'live')!;
    assert.equal(live.status, 'running'); assert.equal(live.executionStatus, 'running');
    assert.equal(live.latestSummary, 'Stored latest'); assert.equal(live.content, 'Original body');
    assert.equal(live.workspace?.cwd, f.workspaceCwd);
    assert.equal(f.calls.filter(call => Array.isArray(call) && call[0] === 'project').length, 1);
    assert.deepEqual(f.calls[0], ['project', Number.MAX_SAFE_INTEGER, 0]);
    assert.deepEqual(await Promise.all(f.files.map(snapshot)), before); assert.deepEqual(f.effects, []);
  }
  f.setList(async () => ({ sessions: [{ id: 'session-live', lastAssistantMessage: 'New session summary' }] }));
  const retry = await f.service.getPlansOverview('project');
  const live = retry.plans.find(plan => plan.id === 'live')!;
  assert.equal(live.status, 'completed'); assert.equal(live.executionStatus, 'completed');
  assert.equal(live.latestSummary, 'New session summary');
  assert.deepEqual(await Promise.all(f.files.map(snapshot)), before); assert.deepEqual(f.effects, []);
});

test('W5 AO overview activity overrides failed state while archived stays terminal without activity admission', async () => {
  const f = await fixture(), before = await Promise.all(f.files.map(snapshot));
  f.active.add('session-failed'); f.active.add('session-archived');
  f.setList(async () => ({ sessions: [{ id: 'session-live', createdAt: '2026-10-24T04:00:00Z',
    lastActivity: '2026-10-24T05:00:00Z', lastAssistantMessage: ' Session summary ' }] }));
  const overview = await f.service.getPlansOverview('project');
  assert.deepEqual(overview.plans.map(plan => plan.id), ['failed', 'live', 'archived']);
  const [failed, live, archived] = overview.plans;
  assert.equal(failed.status, 'running'); assert.equal(failed.executionStatus, 'running');
  assert.equal(live.status, 'completed'); assert.equal(live.executionStatus, 'completed');
  assert.equal(live.latestSummary, 'Session summary');
  assert.equal(live.executionStartedAt, '2026-10-24T04:00:00.000Z');
  assert.equal(live.executionLastActivityAt, '2026-10-24T05:00:00.000Z');
  assert.equal(archived.status, 'archived'); assert.equal(archived.executionStatus, undefined);
  assert.ok(!f.calls.some(call => Array.isArray(call) && call[0] === 'active' && call[1] === 'session-archived'));
  assert.deepEqual(await Promise.all(f.files.map(snapshot)), before); assert.deepEqual(f.effects, []);
});
