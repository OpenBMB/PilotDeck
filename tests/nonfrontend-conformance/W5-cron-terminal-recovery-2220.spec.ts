import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CRON_SCHEDULE_COMPUTATION_VERSION } from '../../src/cron/runtime/CronSchedule.js';
import type { CronTask, CronRunRecord } from '../../src/cron/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2220 native Cron cold recovery reuses original terminal records to delete once reschedule recurring and preserve unknown without effects', async () => {
  const home = await mkdtemp(join(root, 'cron-terminal-recovery-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
  const base: CronTask = { schemaVersion: 1, taskId: 'once', message: 'Original task', status: 'running', projectKey,
    sessionKey: 'cron:once', channelKey: 'cron', revision: 7, timezone: 'UTC',
    schedule: { type: 'once', runAt: '2026-10-22T00:00:00Z' }, nextRunAt: '2026-10-22T00:00:00Z',
    createdAt: '2026-10-21T00:00:00.000Z', updatedAt: '2026-10-22T00:00:00.000Z', lastRunId: 'original-once-run' };
  const recurring: CronTask = { ...base, taskId: 'recurring', sessionKey: 'cron:recurring', lastRunId: 'original-recurring-run',
    schedule: { type: 'cron', expression: '0 12 * * *', timezone: 'UTC' }, scheduleComputationVersion: CRON_SCHEDULE_COMPUTATION_VERSION };
  const unknown: CronTask = { ...base, taskId: 'unknown', sessionKey: 'cron:unknown', lastRunId: 'original-unknown-run' };
  for (const [task, outcome] of [[base, 'completed'], [recurring, 'failed'], [unknown, 'result_unknown']] as const) {
    await store.putTask(task);
    const record: CronRunRecord = { schemaVersion: 1, runId: task.lastRunId!, taskId: task.taskId, projectKey,
      sessionKey: task.sessionKey, startedAt: task.updatedAt, finishedAt: '2026-10-22T00:01:00.000Z', outcome };
    await store.appendRun(record);
  }
  const originalRecurring = await store.getTask('recurring'), originalUnknown = await store.getTask('unknown');
  const originalHistory = await store.listRuns();
  assert.ok(originalRecurring); assert.ok(originalUnknown);
  const historyBytes = await readFile(paths.runHistoryFile, 'utf8'), historyMtime = (await stat(paths.runHistoryFile)).mtimeMs;
  const closes: { sessionKey: string; reason?: string }[] = []; let effects = 0;
  let recoveredBytes = '', recoveredMtime = 0;
  for (let generation = 0; generation < 2; generation++) {
    const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now,
      skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('Recovery must not replay terminal run'); },
      async abortTurn() { assert.fail('No live effect to abort'); }, async closeSession(input) { closes.push(input); } });
    try {
      await runtime.start(); await runtime.runTickOnce();
      const cold = new CronTaskStore(paths);
      assert.equal(await cold.getTask('once'), undefined);
      assert.deepEqual(await cold.getTask('recurring'), { ...originalRecurring, status: 'scheduled', revision: 8,
        nextRunAt: '2026-10-23T12:00:00.000Z', updatedAt: now.toISOString() });
      assert.deepEqual(await cold.getTask('unknown'), { ...originalUnknown, status: 'result_unknown', updatedAt: now.toISOString() });
      assert.deepEqual(await cold.listRuns(), originalHistory);
      assert.equal(await readFile(paths.runHistoryFile, 'utf8'), historyBytes);
      assert.equal((await stat(paths.runHistoryFile)).mtimeMs, historyMtime);
      if (generation === 0) { recoveredBytes = await readFile(paths.tasksFile, 'utf8'); recoveredMtime = (await stat(paths.tasksFile)).mtimeMs; }
      else { assert.equal(await readFile(paths.tasksFile, 'utf8'), recoveredBytes); assert.equal((await stat(paths.tasksFile)).mtimeMs, recoveredMtime); }
    } finally { await runtime.stop(); }
  }
  assert.equal(effects, 0);
  assert.equal(closes.filter(input => input.sessionKey === 'cron:once' && input.reason === 'cron/task-finished').length, 1);
  assert.equal(await readFile(paths.runHistoryFile, 'utf8'), historyBytes);
  assert.equal((await stat(paths.runHistoryFile)).mtimeMs, historyMtime);
});
