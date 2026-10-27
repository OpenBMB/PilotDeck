import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';

test('W4 review W5-PL-01: registry disposal retains a failed retired plugin owner', async () => {
  const registry = new PluginRegistry();
  const failure = new Error('retired-owner-unreleased');
  let oldCalls = 0;
  let newCalls = 0;
  const old = { name: 'same', source: 'builtin' as const, path: '/old', manifest: { name: 'same' },
    async dispose() { oldCalls++; throw failure; } };
  const current = { name: 'same', source: 'builtin' as const, path: '/new', manifest: { name: 'same' },
    async dispose() { newCalls++; } };
  registry.replaceAll([old]);
  const replacement = registry.replaceAll([current]);
  await assert.rejects(replacement.disposeRemoved(), error => error === failure);
  const result = await Promise.allSettled([registry.dispose()]);
  assert.equal(oldCalls, 1, 'must not replay the failed disposer');
  assert.equal(newCalls, 1, 'healthy current owner is still released');
  assert.equal(result[0]?.status, 'rejected', 'failed retired owner must remain in total disposal result');
  assert.equal(registry.state, 'draining');
});

function service(pilotHome: string, projectRoot: string, projectId: string,
  disposeWorkspace?: (strategy: string, cwd: string, root: string) => Promise<void>) {
  return new DiscoveryPlanService({
    pilotHome, resolveProjectId: () => projectId,
    paths: { extractProjectDirectory: async () => projectRoot },
    sessions: { getSessions: async () => ({ sessions: [] }) },
    activity: { isSessionActive: () => false },
    events: { appendRunEvent: async () => undefined, appendRunLog: async () => undefined,
      appendRunLogEvent: async () => undefined, formatLogLine: () => '' },
    ...(disposeWorkspace ? { workspace: { disposeWorkspace, applyWorktreeChanges: async () => ({ applied: true }) } } : {}),
  });
}

test('W4 review W5-AO-01: archive uses the injected project storage identity for both read and write', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w4-w5-resolver-'));
  const projectRoot = join(root, 'project');
  const projectId = 'injected-storage-id';
  const projectDir = join(root, 'always-on', 'projects', projectId);
  const planFile = join(projectDir, 'plans', 'index.json');
  try {
    await mkdir(join(projectDir, 'plans'), { recursive: true });
    await mkdir(join(projectDir, 'cycles'), { recursive: true });
    await writeFile(planFile, JSON.stringify({ schemaVersion: 1, plans: [{ id: 'p', title: 'p',
      status: 'ready', createdAt: new Date(0).toISOString(), summary: '', rationale: '',
      dedupeKey: 'p', sourceRunId: 'r', planFilePath: 'plans/p.md' }] }));
    await writeFile(join(projectDir, 'cycles', 'index.json'), JSON.stringify({ schemaVersion: 1,
      cycles: [{ id: 'c', status: 'active', planIds: ['p'] }] }));
    assert.deepEqual(await service(root, projectRoot, projectId).archiveCycle('project', 'c'), { archived: true });
    const stored = JSON.parse(await readFile(planFile, 'utf8'));
    assert.equal(stored.plans[0].status, 'archived', 'success must update the same index used to select plans');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('W4 review always-on UNI-03: interleaved cycle archives preserve both confirmed statuses', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w4-w5-cycle-writer-'));
  const projectRoot = join(root, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: root, projectKey: projectRoot });
  let unblockFirst!: () => void;
  let firstReached!: () => void;
  const firstGate = new Promise<void>(resolve => { unblockFirst = resolve; });
  const firstEntered = new Promise<void>(resolve => { firstReached = resolve; });
  try {
    await mkdir(paths.cyclesDir, { recursive: true });
    await mkdir(paths.plansDir, { recursive: true });
    await writeFile(paths.planIndexFile, JSON.stringify({ schemaVersion: 1, plans: [] }));
    await writeFile(paths.cycleIndexFile, JSON.stringify({ schemaVersion: 1, cycles: ['a', 'b'].map(id => ({
      id, status: 'active', planIds: [], workspace: { strategy: 'snapshot-copy', cwd: join(root, id) },
    })) }));
    const api = service(root, projectRoot, paths.projectId, async (_strategy, cwd) => {
      if (cwd === join(root, 'a')) { firstReached(); await firstGate; }
    });
    const first = api.archiveCycle('project', 'a');
    await firstEntered;
    await api.archiveCycle('project', 'b');
    unblockFirst();
    await first;
    const stored = JSON.parse(await readFile(paths.cycleIndexFile, 'utf8'));
    assert.deepEqual(stored.cycles.map((cycle: { status: string }) => cycle.status), ['archived', 'archived']);
  } finally { unblockFirst(); await rm(root, { recursive: true, force: true }); }
});
