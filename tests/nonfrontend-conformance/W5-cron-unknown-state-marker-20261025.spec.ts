import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { mapCronRunOutcome, type CronTask } from '../../src/cron/protocol/types.js';

const now = new Date('2026-10-25T00:00:00Z');
async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-unknown-state-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); await mkdir(paths.projectDir, { recursive: true });
  const task: CronTask = { schemaVersion: 1, taskId: 'original', message: 'Original', status: 'scheduled',
    schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' }, sessionKey: 'cron:original', channelKey: 'cron', projectKey,
    revision: 7, createdAt: now.toISOString(), updatedAt: now.toISOString(), nextRunAt: '2099-01-01T00:00:00Z' };
  return { home, projectKey, paths, task };
}

test('W5 Cron unknown task status refuses while unknown terminal outcome survives public query and drives recovery', async t => {
  const f = await fixture(), store = new CronTaskStore(f.paths);
  const invalid = JSON.stringify({ schemaVersion: 1, tasks: [{ ...f.task, status: 'future_status' }] });
  await writeFile(f.paths.tasksFile, invalid); const invalidMtime = (await stat(f.paths.tasksFile)).mtimeMs;
  await assert.rejects(store.listTasks(), /Invalid cron task record/);
  await assert.rejects(store.updateTask('original', task => task), /Invalid cron task record/);
  assert.equal(await readFile(f.paths.tasksFile, 'utf8'), invalid); assert.equal((await stat(f.paths.tasksFile)).mtimeMs, invalidMtime);
  const running = { ...f.task, status: 'running', lastRunId: 'original-run' };
  await writeFile(f.paths.tasksFile, JSON.stringify({ schemaVersion: 1, tasks: [running] }));
  const run = { schemaVersion: 1, runId: 'original-run', taskId: f.task.taskId, sessionKey: f.task.sessionKey,
    projectKey: f.projectKey, startedAt: now.toISOString(), finishedAt: now.toISOString(), outcome: 'future_outcome' };
  const historyBytes = JSON.stringify(run) + '\n'; await writeFile(f.paths.runHistoryFile, historyBytes);
  const historyMtime = (await stat(f.paths.runHistoryFile)).mtimeMs;
  let submits = 0; const closes: string[] = [];
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: f.home, projectKey: f.projectKey,
    now: () => now, store, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() { assert.fail('No admitted active run'); },
    async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    const before = await runtime.listTasks({ includeHistory: true });
    assert.equal(before.tasks[0]?.status, 'running');
    assert.equal(before.recentRuns?.[0]?.outcome, 'future_outcome');
    assert.equal(mapCronRunOutcome(before.recentRuns?.[0]?.outcome, before.recentRuns?.[0]?.finishedAt), 'completed');
    await runtime.start();
    const after = await runtime.listTasks({ includeHistory: true });
    assert.deepEqual(after.tasks, []); assert.equal(after.recentRuns?.[0]?.outcome, 'future_outcome');
    assert.equal(await readFile(f.paths.runHistoryFile, 'utf8'), historyBytes);
    assert.equal((await stat(f.paths.runHistoryFile)).mtimeMs, historyMtime);
    assert.deepEqual(closes, ['cron:original']); assert.equal(submits, 0);
    assert.deepEqual(await new CronTaskStore(f.paths).listTasks(), []);
    t.diagnostic(JSON.stringify({ unknownTaskStatus: 'refused without rewrite', unknownOutcome: 'retained', projection: 'completed',
      startupRecovery: 'one-time task removed from original terminal record', historyUnchanged: true, submits, closes }));
  } finally { await runtime.stop(); }
});

test('W5 public Cron Manager startup rewrites future migration marker without version admission', async t => {
  const f = await fixture();
  await new CronTaskStore(f.paths).putTask(f.task);
  const marker = join(f.paths.rootDir, 'store-migration-v1.json');
  const future = JSON.stringify({ version: 999, completedAt: now.toISOString(), futureField: { keep: true } });
  await writeFile(marker, future);
  const before = JSON.parse(await readFile(f.paths.tasksFile, 'utf8'));
  let submits = 0; const closes: string[] = [];
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: f.home, now: () => now,
    logger: { info() {}, warn() {} } });
  manager.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() { assert.fail('No active run'); },
    async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    await manager.start();
    const migrated = JSON.parse(await readFile(marker, 'utf8'));
    assert.equal(migrated.version, 1); assert.equal(typeof migrated.completedAt, 'string'); assert.equal(migrated.futureField, undefined);
    const result = await manager.listTasks({ projectKey: f.projectKey, includeHistory: true });
    assert.equal(result.tasks[0]?.taskId, 'original'); assert.equal(result.tasks[0]?.revision, 7);
    assert.deepEqual(result.recentRuns, []); assert.deepEqual(JSON.parse(await readFile(f.paths.tasksFile, 'utf8')), before);
    const after = await readFile(f.paths.tasksFile);
    await manager.stop(); assert.ok((await readFile(f.paths.tasksFile)).equals(after));
    assert.equal(submits, 0); assert.deepEqual(closes, ['cron:original', 'cron:original']);
    t.diagnostic(JSON.stringify({ markerBefore: 999, markerAfter: migrated.version, futureMetadataRetained: false,
      taskStructureUnchanged: true, postStartupBytesUnchanged: true, revision: result.tasks[0]?.revision, submits, closes: closes.length }));
  } finally { await manager.stop(); }
});
