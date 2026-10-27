import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }

test('W5 AO public native startup retains legacy records while assembly advertises storage migration before scheduler', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-start-migration-'));
  const projectKey = join(home, 'project'), workspace = join(home, 'legacy-workspace');
  await mkdir(projectKey); await mkdir(workspace);
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), now = new Date('2026-10-25T03:00:00Z');
  await new DiscoveryStateStore(paths).write({ ...defaultDiscoveryState(now), lastRunId: 'legacy-parent', todayRunCount: 4,
    currentWorkspace: { runId: 'legacy-parent', strategy: 'snapshot-copy', cwd: workspace, metadata: { retained: 'legacy' } } });
  await new DiscoveryPlanStore(paths).upsert({ id: 'legacy-plan', title: 'Original', status: 'ready', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'legacy', sourceRunId: 'legacy-parent', planFilePath: 'plans/legacy-plan.md',
    workspace: { strategy: 'snapshot-copy', handle: 'legacy-handle', cwd: workspace } });
  const files = [paths.stateFile, paths.planIndexFile], original = await Promise.all(files.map(snapshot));
  const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 60;
  config.projects = { [projectKey]: { enabled: true } };
  let effects = 0, migrationCalls = 0;
  const nativeMigration = WorkCycleStore.prototype.migrateFromLegacy;
  WorkCycleStore.prototype.migrateFromLegacy = async function () { migrationCalls++; return nativeMigration.call(this); };
  const declarations: string[] = [];
  try {
    for (let owner = 0; owner < 2; owner++) {
      const runtime = createAlwaysOnRuntime({ pilotHome: home, projectKey, config, now: () => now, skipToolCreation: true,
        logger: { info() {}, warn() {} } });
      declarations.push(runtime.moduleAssembly.find(record => record.moduleId === 'AlwaysOnControlPort')!.lifecycle.ready);
      runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
      try { await runtime.start(); } finally { await runtime.stop(); }
      assert.deepEqual(await Promise.all(files.map(snapshot)), original);
      assert.equal(existsSync(paths.cycleIndexFile), false);
      assert.equal(existsSync(paths.discoveryLockFile), false);
      const cold = await new DiscoveryStateStore(paths).read(now);
      assert.equal(cold.currentWorkspace?.cwd, workspace); assert.equal(cold.activeWorkCycleId, undefined);
      assert.equal((await new DiscoveryPlanStore(paths).getRecord('legacy-plan'))?.workCycleId, undefined);
    }
    assert.deepEqual(declarations, ['storage migration before scheduler', 'storage migration before scheduler']);
    assert.equal(migrationCalls, 0); assert.equal(effects, 0);
    const migrated = await new WorkCycleStore(paths).migrateFromLegacy(); assert.ok(migrated);
    assert.equal(migrationCalls, 1); assert.deepEqual(migrated.planIds, ['legacy-plan']);
    const cold = await new DiscoveryStateStore(paths).read(now);
    assert.equal(cold.activeWorkCycleId, migrated.id); assert.equal(cold.currentWorkspace, undefined);
    assert.equal(cold.todayRunCount, 4); assert.equal(cold.lastRunId, 'legacy-parent');
    assert.equal((await new DiscoveryPlanStore(paths).getRecord('legacy-plan'))?.workCycleId, migrated.id);
    assert.equal(effects, 0);
    t.diagnostic(JSON.stringify({ sequentialNativeOwners: 2, declarations, migrationCallsDuringStartup: 0,
      legacyBytesAndNsMtimePreserved: true, explicitNativeMigrationCalls: migrationCalls, explicitMigrationLinksPlan: true, effects,
      boundary: 'Public runtime start/stop with default native AO storage;60-minute timer stopped before dispatch. No Gateway business turn,workspace flow,concurrent process or migration transaction claim' }));
  } finally { WorkCycleStore.prototype.migrateFromLegacy = nativeMigration; }
});
