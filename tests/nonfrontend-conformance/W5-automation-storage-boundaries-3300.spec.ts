import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { DiscoveryStateStore, defaultDiscoveryState } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
async function snapshot(file: string) { return { bytes: await readFile(file, 'utf8'), mtime: (await stat(file)).mtimeMs }; }

test('W5 3300 native Cron discovery unions task history and marker identities without rewriting inputs', async () => {
  const home = await mkdtemp(join(root, 'cron-discovery-'));
  const projects = ['task', 'history', 'marker'].map(name => join(home, name));
  const paths = projects.map(projectKey => resolveCronPaths({ pilotHome: home, projectKey }));
  for (const path of paths) await mkdir(path.projectDir, { recursive: true });
  const taskFile = paths[0].tasksFile, historyFile = paths[1].runHistoryFile, marker = join(paths[2].projectDir, '.cwd');
  await writeFile(taskFile, JSON.stringify({ schemaVersion: 1, tasks: [{ projectKey: projects[0] }, { projectKey: projects[1] }, { projectKey: '' }] }));
  await writeFile(historyFile, '{bad-json\n' + JSON.stringify({ projectKey: projects[1] }) + '\n' + JSON.stringify({ projectKey: projects[0] }) + '\n');
  await writeFile(marker, `  ${projects[2]}/child/..  \n`);
  await writeFile(join(paths[0].rootDir, 'projects', 'regular-file'), 'ignored');
  const files = [taskFile, historyFile, marker], before = await Promise.all(files.map(snapshot));
  const provider = createNativeCronProjectStorageProvider();
  assert.deepEqual(await provider.listProjectKeys({ pilotHome: home }), projects.map(value => resolve(value)).sort());
  assert.deepEqual(await Promise.all(files.map(snapshot)), before);
  await mkdir(join(paths[0].projectDir, '.cwd'));
  await assert.rejects(provider.listProjectKeys({ pilotHome: home }), error => (error as NodeJS.ErrnoException).code === 'EISDIR');
  assert.deepEqual(await Promise.all(files.map(snapshot)), before);
});

test('W5 3300 native Cron startup discovers history only project after empty unstarted global query', async () => {
  const home = await mkdtemp(join(root, 'cron-history-discovery-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const run = { schemaVersion: 1 as const, runId: 'history-original', taskId: 'task-original', sessionKey: 'session-original',
    projectKey, startedAt: now.toISOString(), finishedAt: now.toISOString(), outcome: 'completed' as const };
  await new CronTaskStore(paths).appendRun(run);
  const original = await new CronTaskStore(paths).listRuns();
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, logger: { info() {}, warn() {} } });
  let effects = 0;
  manager.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('history discovery must not submit'); },
    async abortTurn() { effects++; assert.fail('no active run'); }, async closeSession() { effects++; } });
  try {
    assert.deepEqual(await manager.listTasks({ includeHistory: true }), { tasks: [], recentRuns: [] });
    await manager.start();
    assert.deepEqual(await manager.listTasks({ includeHistory: true }), { tasks: [], recentRuns: original });
    assert.equal(await readFile(join(paths.projectDir, '.cwd'), 'utf8'), projectKey + '\n');
    const migration = JSON.parse(await readFile(join(paths.rootDir, 'store-migration-v1.json'), 'utf8'));
    assert.equal(migration.version, 1);
    assert.deepEqual(await new CronTaskStore(paths).listRuns(), original);
    assert.equal(effects, 0);
  } finally { await manager.stop(); }
  assert.equal(effects, 0);
});

test('W5 3300 native AO state read normalization stays read only until supported transition persists', async () => {
  const home = await mkdtemp(join(root, 'ao-state-transition-'));
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  await mkdir(paths.projectDir, { recursive: true });
  const seed = { ...defaultDiscoveryState(now), todayRunCount: 4, consecutiveFailures: 2,
    lastRunId: 'prior-run', lastPlanId: 'original-plan', lastFireOutcome: 'failed',
    activeWorkCycleId: 'original-cycle', optionalFuture: 'source-only' };
  await writeFile(paths.stateFile, JSON.stringify(seed));
  const before = await snapshot(paths.stateFile), nextDay = new Date('2026-10-24T00:00:00Z');
  const store = new DiscoveryStateStore(paths), normalized = await store.read(nextDay);
  assert.equal(normalized.todayKey, '2026-10-24'); assert.equal(normalized.todayRunCount, 0);
  assert.equal(normalized.lastRunId, 'prior-run'); assert.equal(normalized.consecutiveFailures, 2);
  assert.deepEqual(await snapshot(paths.stateFile), before);
  await store.markFireStarted('next-run', nextDay);
  const persisted = JSON.parse(await readFile(paths.stateFile, 'utf8'));
  assert.equal(persisted.todayKey, '2026-10-24'); assert.equal(persisted.todayRunCount, 1);
  assert.equal(persisted.lastRunId, 'next-run'); assert.equal(persisted.lastPlanId, 'original-plan');
  assert.equal(persisted.activeWorkCycleId, 'original-cycle'); assert.equal(persisted.optionalFuture, undefined);
  assert.equal(persisted.lastFireStartedAt, nextDay.toISOString());
  for (const [outcome, failures] of [['failed', 3], ['result_unknown', 0], ['failed', 1], ['aborted', 0], ['no_plan', 0], ['executed', 0]] as const) {
    await store.markFireCompleted({ outcome, runId: 'next-run', planId: 'original-plan', now: nextDay });
    const cold = await new DiscoveryStateStore(paths).read(nextDay);
    assert.equal(cold.lastFireOutcome, outcome); assert.equal(cold.consecutiveFailures, failures);
    assert.equal(cold.todayRunCount, 1); assert.equal(cold.lastRunId, 'next-run');
    assert.equal(cold.activeWorkCycleId, 'original-cycle');
  }
});
