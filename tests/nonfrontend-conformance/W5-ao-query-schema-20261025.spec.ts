import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-query-schema-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const effects: string[] = [], reads: string[] = [];
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { reads.push('sessions'); return { sessions: [] }; } },
    activity: { isSessionActive() { reads.push('activity'); return false; } },
    events: { async appendRunEvent() { effects.push('event'); }, async appendRunLog() { effects.push('log'); },
      async appendRunLogEvent() { effects.push('log-event'); }, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { effects.push('apply'); return { applied: true }; },
      async disposeWorkspace() { effects.push('dispose'); } },
    state: { async clearActiveWorkCycleId() { effects.push('clear'); } },
  });
  return { paths, projectKey, service, effects, reads };
}

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }; }
async function put(file: string, value: unknown) {
  await mkdir(dirname(file), { recursive: true }); await writeFile(file, JSON.stringify(value));
}

test('W5 public AO plan queries normalize future schema and status while native plan reader refuses original bytes', async t => {
  const f = await fixture();
  const plan = { id: 'plan', title: 'Original', status: 'ready', createdAt: '2026-10-25T00:00:00Z',
    summary: 'Original', rationale: '', dedupeKey: 'original', sourceRunId: 'parent', planFilePath: 'plans/missing.md' };
  for (const [label, index, nativeError, projectedStatus] of [
    ['future-schema', { schemaVersion: 999, plans: [plan] }, /Unsupported Always-On plan index schema/, 'ready'],
    ['future-status', { schemaVersion: 1, plans: [{ ...plan, status: 'future-status' }] }, /Invalid Always-On plan index JSON/, 'future-status'],
    ['missing-status', { schemaVersion: 1, plans: [{ ...plan, status: undefined }] }, /Invalid Always-On plan index JSON/, 'ready'],
  ] as const) {
    await put(f.paths.planIndexFile, index); const before = await snapshot(f.paths.planIndexFile);
    await assert.rejects(new DiscoveryPlanStore(f.paths).readIndex(), nativeError);
    const stored = await f.service.readStore('project');
    assert.equal(stored.version, index.schemaVersion); assert.equal(stored.plans[0].status, projectedStatus);
    const overview = await f.service.getPlansOverview('project');
    assert.equal(overview.plans.length, 1); assert.equal(overview.plans[0].status, projectedStatus);
    assert.equal(overview.plans[0].content, '');
    assert.deepEqual(await snapshot(f.paths.planIndexFile), before);
    assert.deepEqual(f.effects, []);
    t.diagnostic(JSON.stringify({ label, native: 'refused', serviceVersion: stored.version,
      serviceStatus: projectedStatus, sourceUnchanged: true }));
  }
});

test('W5 public AO cycle overview preserves native schema refusal but empty plan overview bypasses corrupt cycle read', async () => {
  const f = await fixture();
  await put(f.paths.planIndexFile, { schemaVersion: 1, plans: [] });
  for (const cycleIndex of [{ schemaVersion: 999, cycles: [] },
    { schemaVersion: 1, cycles: [{ id: 'cycle', status: 'future-status' }] }]) {
    await put(f.paths.cycleIndexFile, cycleIndex);
    const before = await snapshot(f.paths.cycleIndexFile), plansBefore = await snapshot(f.paths.planIndexFile);
    await assert.rejects(new WorkCycleStore(f.paths).readIndex(), /recovery is required/);
    await assert.rejects(f.service.getCyclesOverview('project'), /recovery is required/);
    assert.deepEqual(await f.service.getPlansOverview('project'), { plans: [] });
    assert.deepEqual(f.reads, []); assert.deepEqual(f.effects, []);
    assert.deepEqual(await snapshot(f.paths.cycleIndexFile), before);
    assert.deepEqual(await snapshot(f.paths.planIndexFile), plansBefore);
  }
  await put(f.paths.planIndexFile, { schemaVersion: 1, plans: [{ id: 'plan', status: 'ready' }] });
  const cycleBefore = await snapshot(f.paths.cycleIndexFile), plansBefore = await snapshot(f.paths.planIndexFile);
  await assert.rejects(f.service.getPlansOverview('project'), /recovery is required/);
  assert.deepEqual(f.reads, ['sessions']); assert.deepEqual(f.effects, []);
  assert.deepEqual(await snapshot(f.paths.cycleIndexFile), cycleBefore);
  assert.deepEqual(await snapshot(f.paths.planIndexFile), plansBefore);
});
