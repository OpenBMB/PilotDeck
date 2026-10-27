import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { WorkCycleIndex } from '../../src/always-on/protocol/types.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2120 native legacy migration serializes competing cold migration and create under one original cycle owner', async () => {
  const home = await mkdtemp(join(root, 'ao-migration-owner-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), workspace = join(home, 'legacy-workspace');
  await mkdir(workspace); const source = join(workspace, 'original.txt'); await writeFile(source, 'legacy workspace\n');
  const sourceMtime = (await stat(source)).mtimeMs;
  await mkdir(dirname(paths.stateFile), { recursive: true }); await mkdir(dirname(paths.planIndexFile), { recursive: true });
  const legacy = { runId: 'legacy-parent', cwd: workspace, strategy: 'snapshot-copy', metadata: { original: 'identity' } };
  await writeFile(paths.stateFile, JSON.stringify({ ...defaultDiscoveryState(now), currentWorkspace: legacy }));
  await writeFile(paths.planIndexFile, JSON.stringify({ schemaVersion: 1, plans: [
    { id: 'legacy-plan', status: 'ready', workspace: { cwd: workspace } },
  ] }));
  let release!: () => void, reached!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; }), entered = new Promise<void>(resolve => { reached = resolve; });
  let migrationWrites = 0;
  class PausedMigrationStore extends WorkCycleStore {
    override async writeIndex(index: WorkCycleIndex) {
      migrationWrites++; assert.equal(index.cycles.length, 1); assert.equal(index.cycles[0].createdByRunId, 'legacy-parent');
      reached(); await gate; await super.writeIndex(index);
    }
  }
  const original = new PausedMigrationStore(paths), cold = new WorkCycleStore(paths);
  const first = original.migrateFromLegacy(); await entered;
  let secondSettled = false, createSettled = false;
  const second = cold.migrateFromLegacy().then(value => { secondSettled = true; return value; });
  const created = cold.create({ runId: 'new-parent', projectKey, strategy: 'snapshot-copy', cwd: join(home, 'new-workspace'),
    metadata: { original: 'new' } }, 'new-parent', 'new-cycle', now).then(value => { createSettled = true; return value; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(secondSettled, false); assert.equal(createSettled, false);
    assert.equal(existsSync(paths.cycleIndexFile), false);
  } finally { release(); }
  const migrated = await first; assert.ok(migrated);
  assert.equal(await second, undefined); assert.equal((await created).id, 'new-cycle'); assert.equal(migrationWrites, 1);
  const persisted = await new WorkCycleStore(paths).readIndex(); assert.equal(persisted.cycles.length, 2);
  const legacyCycle = persisted.cycles.find(cycle => cycle.id === migrated.id); assert.ok(legacyCycle);
  assert.equal(legacyCycle.createdByRunId, legacy.runId); assert.equal(legacyCycle.workspace.cwd, workspace);
  assert.deepEqual(legacyCycle.workspace.metadata, legacy.metadata); assert.deepEqual(legacyCycle.planIds, ['legacy-plan']);
  assert.equal(persisted.cycles.find(cycle => cycle.id === 'new-cycle')?.createdByRunId, 'new-parent');
  const state = await new DiscoveryStateStore(paths).read(now);
  assert.equal(state.activeWorkCycleId, migrated.id); assert.equal(state.currentWorkspace, undefined);
  const plan = await new DiscoveryPlanStore(paths).getRecord('legacy-plan');
  assert.equal(plan?.workCycleId, migrated.id); assert.equal(plan?.workspace, undefined); assert.equal(plan?.status, 'ready');
  const files = [paths.stateFile, paths.planIndexFile, paths.cycleIndexFile];
  const before = await Promise.all(files.map(async file => ({ text: await readFile(file, 'utf8'), mtime: (await stat(file)).mtimeMs })));
  assert.equal(await new WorkCycleStore(paths).migrateFromLegacy(), undefined);
  for (const [index, file] of files.entries()) {
    assert.equal(await readFile(file, 'utf8'), before[index].text); assert.equal((await stat(file)).mtimeMs, before[index].mtime);
  }
  assert.equal(await readFile(source, 'utf8'), 'legacy workspace\n'); assert.equal((await stat(source)).mtimeMs, sourceMtime);
});
