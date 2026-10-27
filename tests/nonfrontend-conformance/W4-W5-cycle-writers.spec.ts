import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';
import type { WorkCycleIndex } from '../../src/always-on/protocol/types.js';

for (const mutation of ['addPlan', 'create'] as const) {
  test(`W4 W5 R03 original cycle ${mutation} writer preserves a confirmed Web archive`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w4-w5-cycle-writers-'));
    const projectRoot = join(root, 'project');
    const paths = resolveAlwaysOnPaths({ pilotHome: root, projectKey: projectRoot });
    let unblock!: () => void, entered!: () => void;
    const gate = new Promise<void>(resolve => { unblock = resolve; });
    const reached = new Promise<void>(resolve => { entered = resolve; });
    let archiveReached!: () => void;
    const archiveWorkspace = new Promise<void>(resolve => { archiveReached = resolve; });
    class PausedRuntimeStore extends WorkCycleStore {
      override async writeIndexUnlocked(index: WorkCycleIndex) {
        entered();
        await gate;
        const result = await super.writeIndexUnlocked(index);
        return result;
      }
    }
    const runtime = new PausedRuntimeStore(paths);
    try {
      await mkdir(paths.cyclesDir, { recursive: true });
      await mkdir(paths.plansDir, { recursive: true });
      await writeFile(paths.planIndexFile, JSON.stringify({ schemaVersion: 1, plans: [] }));
      await writeFile(paths.cycleIndexFile, JSON.stringify({ schemaVersion: 1, cycles: [{ id: 'a',
        projectKey: projectRoot, status: 'active', planIds: [], createdAt: new Date(0).toISOString(),
        workspace: { strategy: 'snapshot-copy', cwd: join(root, 'workspace') } }] }));
      const service = new DiscoveryPlanService({ pilotHome: root, resolveProjectId: () => paths.projectId,
        workspace: { disposeWorkspace: async () => { archiveReached(); } } as never,
        paths: { extractProjectDirectory: async () => projectRoot }, sessions: { getSessions: async () => ({ sessions: [] }) },
        activity: { isSessionActive: () => false }, events: { appendRunEvent: async () => undefined,
          appendRunLog: async () => undefined, appendRunLogEvent: async () => undefined, formatLogLine: () => '' } });
      const pending = mutation === 'addPlan' ? runtime.addPlan('a', 'p') : runtime.create({
        runId: 'r', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: join(root, 'new-workspace'), metadata: {},
      }, 'r', 'b', new Date(0));
      await reached;
      let archived = false;
      const archive = service.archiveCycle('project', 'a').then(result => { archived = true; return result; });
      await archiveWorkspace;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(archived, false, 'archive must wait for the original paused index writer');
      unblock();
      await pending;
      assert.deepEqual(await archive, { archived: true });
      assert.equal((await runtime.getRecord('a'))?.status, 'archived', 'original runtime writer must retain confirmed Web status');
      if (mutation === 'addPlan') assert.deepEqual((await runtime.getRecord('a'))?.planIds, ['p']);
      else assert.ok(await runtime.getRecord('b'));
    } finally { unblock(); await rm(root, { recursive: true, force: true }); }
  });
}

test('W5 R03 migration source keeps the cycle-index read/mutate/write under the keyed owner', async () => {
  const source = await readFile(new URL('../../src/always-on/storage/WorkCycleStore.ts', import.meta.url), 'utf8');
  const migration = source.slice(source.indexOf('async migrateFromLegacy'), source.indexOf('async updateStatus'));
  assert.match(migration, /return this\.mutateIndex\(async \(existing\)/);
  assert.match(migration, /existing\.cycles\.length > 0/);
  assert.match(migration, /existing\.cycles\.push\(record\);\s*await this\.writeIndexUnlocked\(existing\);/s);
  assert.doesNotMatch(migration, /const existing = await this\.readIndex\(\)/);
});
