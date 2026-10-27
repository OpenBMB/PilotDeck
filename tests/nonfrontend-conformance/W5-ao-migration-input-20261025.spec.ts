import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

const now = new Date('2026-10-25T00:00:00Z');

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-migration-input-'));
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const workspace = join(home, 'workspace');
  await mkdir(workspace);
  await writeFile(join(workspace, 'original.txt'), 'original legacy workspace\n');
  await mkdir(dirname(paths.stateFile), { recursive: true });
  await writeFile(paths.stateFile, JSON.stringify({ ...defaultDiscoveryState(now), currentWorkspace: {
    runId: 'legacy-parent', cwd: workspace, strategy: 'snapshot-copy', metadata: { original: true },
  } }));
  return { paths, workspace };
}

async function snapshot(file: string) {
  return { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs };
}

test('W5 native AO migration accepts absent plan index and preserves one cold cycle without creating plans', async () => {
  const { paths, workspace } = await fixture();
  assert.equal(existsSync(paths.planIndexFile), false);
  const workspaceBefore = await snapshot(join(workspace, 'original.txt'));
  const migrated = await new WorkCycleStore(paths).migrateFromLegacy();
  assert.ok(migrated);
  assert.equal(migrated.createdByRunId, 'legacy-parent');
  assert.equal(migrated.workspace.cwd, workspace);
  assert.deepEqual(migrated.workspace.metadata, { original: true });
  assert.deepEqual(migrated.planIds, []);
  const state = await new DiscoveryStateStore(paths).read(now);
  assert.equal(state.activeWorkCycleId, migrated.id);
  assert.equal(state.currentWorkspace, undefined);
  assert.equal(existsSync(paths.planIndexFile), false);
  const stateBefore = await snapshot(paths.stateFile), cyclesBefore = await snapshot(paths.cycleIndexFile);
  assert.equal(await new WorkCycleStore(paths).migrateFromLegacy(), undefined);
  assert.deepEqual((await new WorkCycleStore(paths).readIndex()).cycles.map(cycle => cycle.id), [migrated.id]);
  assert.deepEqual(await snapshot(paths.stateFile), stateBefore);
  assert.deepEqual(await snapshot(paths.cycleIndexFile), cyclesBefore);
  assert.deepEqual(await snapshot(join(workspace, 'original.txt')), workspaceBefore);
  assert.equal(existsSync(paths.planIndexFile), false);
});

test('W5 native AO migration refuses missing or future plan status before any linkage write', async () => {
  for (const status of [undefined, 'future-status']) {
    const { paths, workspace } = await fixture();
    await mkdir(dirname(paths.planIndexFile), { recursive: true });
    await writeFile(paths.planIndexFile, JSON.stringify({ schemaVersion: 1,
      plans: [{ id: 'legacy-plan', ...(status === undefined ? {} : { status }), workspace: { cwd: workspace } }],
    }));
    const stateBefore = await snapshot(paths.stateFile), plansBefore = await snapshot(paths.planIndexFile);
    const workspaceBefore = await snapshot(join(workspace, 'original.txt'));
    for (let attempt = 0; attempt < 2; attempt++) {
      await assert.rejects(new WorkCycleStore(paths).migrateFromLegacy(), error => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, 'Invalid Always-On plan index JSON; recovery is required.');
        assert.ok(error.cause instanceof Error);
        assert.equal(error.cause.message, 'Unsupported Always-On plan status; recovery is required.');
        return true;
      });
      assert.equal(existsSync(paths.cycleIndexFile), false);
      assert.deepEqual(await snapshot(paths.stateFile), stateBefore);
      assert.deepEqual(await snapshot(paths.planIndexFile), plansBefore);
      assert.deepEqual(await snapshot(join(workspace, 'original.txt')), workspaceBefore);
    }
  }
});
