import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }
async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }

test('W5 AO legacy migration held state snapshot overwrites acknowledged native start outside state mutation queue', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-migration-state-overlap-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const workspace = join(home, 'legacy-workspace'); await mkdir(workspace);
  const now = new Date('2026-10-25T03:00:00Z');
  const state = new DiscoveryStateStore(paths), plans = new DiscoveryPlanStore(paths), cycles = new WorkCycleStore(paths);
  await state.write({ ...defaultDiscoveryState(now), lastRunId: 'legacy-parent', todayRunCount: 4,
    currentWorkspace: { runId: 'legacy-parent', strategy: 'snapshot-copy', cwd: workspace, metadata: { retained: 'legacy' } } });
  await plans.upsert({ id: 'legacy-plan', title: 'Original', status: 'ready', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'legacy', sourceRunId: 'legacy-parent', planFilePath: 'plans/legacy-plan.md',
    workspace: { strategy: 'snapshot-copy', handle: 'legacy-handle', cwd: workspace } });
  const entered = gate(), release = gate(), nativeRead = fs.promises.readFile;
  let reads = 0;
  fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
    const original = await nativeRead(...args);
    if (String(args[0]) === paths.stateFile && ++reads === 2) {
      assert.equal(JSON.parse(String(original)).todayRunCount, 4);
      entered.resolve(); await release.promise;
    }
    return original;
  }) as typeof fs.promises.readFile;
  syncBuiltinESMExports();
  const migrating = cycles.migrateFromLegacy(), observed = Promise.allSettled([migrating]);
  try {
    await entered.promise;
    assert.equal((await new WorkCycleStore(paths).readIndex()).cycles.length, 1);
    const acknowledged = await new DiscoveryStateStore(paths).markFireStarted('acknowledged-new-run', now);
    assert.equal(acknowledged.todayRunCount, 5); assert.equal(acknowledged.lastRunId, 'acknowledged-new-run');
    assert.equal(acknowledged.lastFireStartedAt, now.toISOString());
    assert.equal((await new DiscoveryStateStore(paths).read(now)).todayRunCount, 5);
    release.resolve();
    const migrated = await migrating; assert.ok(migrated);
    const cold = await new DiscoveryStateStore(paths).read(now);
    assert.equal(cold.todayRunCount, 4); assert.equal(cold.lastRunId, 'legacy-parent');
    assert.equal(cold.lastFireStartedAt, undefined); assert.equal(cold.currentWorkspace, undefined);
    assert.equal(cold.activeWorkCycleId, migrated.id);
    assert.deepEqual(migrated.planIds, ['legacy-plan']);
    assert.equal((await new DiscoveryPlanStore(paths).getRecord('legacy-plan'))?.workCycleId, migrated.id);
    const files = [paths.stateFile, paths.cycleIndexFile, paths.planIndexFile];
    const terminal = await Promise.all(files.map(snapshot));
    assert.equal(await new WorkCycleStore(paths).migrateFromLegacy(), undefined);
    assert.deepEqual(await Promise.all(files.map(snapshot)), terminal);
    t.diagnostic(JSON.stringify({ stateReads: reads, acknowledgedCount: acknowledged.todayRunCount, coldCount: cold.todayRunCount,
      acknowledgedRun: acknowledged.lastRunId, coldRun: cold.lastRunId, startTimestampLost: cold.lastFireStartedAt === undefined,
      migratedCycles: 1, planLinked: true, coldRetryRestoresAcknowledgment: false,
      boundary: 'Native migration second state read held after original read;real StateStore start commits before migration direct write. No Scheduler/Gateway/process/physical workspace effect;production migration call site not established' }));
  } finally { release.resolve(); await observed; fs.promises.readFile = nativeRead; syncBuiltinESMExports(); }
});

test('W5 AO held native start restores legacy workspace after migration acknowledgment and cold migration repairs linkage', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-state-migration-overlap-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const workspace = join(home, 'legacy-workspace'); await mkdir(workspace);
  const now = new Date('2026-10-25T03:00:00Z');
  const state = new DiscoveryStateStore(paths), plans = new DiscoveryPlanStore(paths);
  await state.write({ ...defaultDiscoveryState(now), lastRunId: 'legacy-parent', todayRunCount: 4,
    currentWorkspace: { runId: 'legacy-parent', strategy: 'snapshot-copy', cwd: workspace, metadata: { retained: 'legacy' } } });
  await plans.upsert({ id: 'legacy-plan', title: 'Original', status: 'ready', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'legacy', sourceRunId: 'legacy-parent', planFilePath: 'plans/legacy-plan.md',
    workspace: { strategy: 'snapshot-copy', handle: 'legacy-handle', cwd: workspace } });
  const entered = gate(), release = gate(), nativeRead = state.read.bind(state);
  state.read = async at => { const original = await nativeRead(at); entered.resolve(); await release.promise; return original; };
  const starting = state.markFireStarted('acknowledged-new-run', now), observed = Promise.allSettled([starting]);
  try {
    await entered.promise;
    const migrated = await new WorkCycleStore(paths).migrateFromLegacy(); assert.ok(migrated);
    const linked = await new DiscoveryStateStore(paths).read(now);
    assert.equal(linked.activeWorkCycleId, migrated.id); assert.equal(linked.currentWorkspace, undefined);
    const linkedFiles = await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile)]);
    release.resolve(); const acknowledged = await starting;
    assert.equal(acknowledged.todayRunCount, 5); assert.equal(acknowledged.lastRunId, 'acknowledged-new-run');
    const cold = await new DiscoveryStateStore(paths).read(now);
    assert.equal(cold.activeWorkCycleId, undefined); assert.equal(cold.currentWorkspace?.cwd, workspace);
    assert.equal(cold.todayRunCount, 5); assert.equal(cold.lastFireStartedAt, now.toISOString());
    assert.deepEqual(await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile)]), linkedFiles);
    const recovered = await new WorkCycleStore(paths).migrateFromLegacy(); assert.ok(recovered);
    assert.equal(recovered.id, migrated.id);
    const repaired = await new DiscoveryStateStore(paths).read(now);
    assert.equal(repaired.activeWorkCycleId, migrated.id); assert.equal(repaired.currentWorkspace, undefined);
    assert.equal(repaired.todayRunCount, 5); assert.equal(repaired.lastRunId, 'acknowledged-new-run');
    assert.equal(repaired.lastFireStartedAt, now.toISOString());
    assert.equal((await new WorkCycleStore(paths).readIndex()).cycles.length, 1);
    assert.deepEqual(await Promise.all([snapshot(paths.cycleIndexFile), snapshot(paths.planIndexFile)]), linkedFiles);
    t.diagnostic(JSON.stringify({ migrationAcknowledgedPointer: migrated.id, pointerAfterStart: cold.activeWorkCycleId ?? null,
      legacyWorkspaceRestored: true, countAfterStart: cold.todayRunCount, explicitColdMigrationRepairsSameCycle: true,
      finalCount: repaired.todayRunCount, cycleAndPlanRewriteAfterFirstMigration: false,
      boundary: 'Actual StateStore read result held while direct legacy migration commits;no production migration invocation/Scheduler or Gateway effect established' }));
  } finally { release.resolve(); await observed; state.read = nativeRead; }
});
