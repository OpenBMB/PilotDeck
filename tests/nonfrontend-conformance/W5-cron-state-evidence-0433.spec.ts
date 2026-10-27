import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronFire, type CronActiveRun } from '../../src/cron/runtime/CronFire.js';
import { CRON_SCHEDULE_COMPUTATION_VERSION } from '../../src/cron/runtime/CronSchedule.js';
import { cronRunEventsPath, resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import type { CronTask } from '../../src/cron/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root, 'W5 artifact root required');

test('W5 0433 concurrent public cron edits preserve one revision winner and cold state', async () => {
  const home = await mkdtemp(join(root, 'edit-'));
  const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const runtime = createCronRuntime({
    config: defaultCronConfig(), pilotHome: home, projectKey,
    now: () => new Date('2026-10-23T00:00:00.000Z'), uuid: () => 'edit-task', skipToolCreation: true,
  });
  try {
    const { task } = await runtime.createTask({ projectKey, message: 'Original',
      schedule: { type: 'cron', expression: '0 * * * *', timezone: 'UTC' } });
    const updates = ['First', 'Second'].map(message => ({ taskId: task.taskId, projectKey,
      expectedRevision: 0, message, schedule: { type: 'cron' as const, expression: '0 8 * * *', timezone: 'UTC' } }));
    const results = await Promise.all(updates.map(input => runtime.updateTask(input)));
    assert.equal(results.filter(result => result.updated).length, 1);
    assert.deepEqual(results.find(result => !result.updated), { updated: false, reason: 'conflict' });
    const winner = results.find(result => result.updated);
    assert.ok(winner?.updated);
    const cold = new CronTaskStore(paths);
    const saved = await cold.getTask(task.taskId);
    assert.equal(saved?.message, winner.task.message);
    assert.equal(saved?.revision, 1);
    assert.equal(saved?.taskId, task.taskId);
    assert.equal(saved?.sessionKey, task.sessionKey);
    assert.equal(saved?.channelKey, task.channelKey);
    assert.equal(saved?.projectKey, task.projectKey);
    assert.equal(saved?.createdAt, task.createdAt);
    assert.equal(saved?.scheduleComputationVersion, CRON_SCHEDULE_COMPUTATION_VERSION);
    assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')).tasks,
      JSON.parse(JSON.stringify([saved])));
  } finally {
    await runtime.stop();
  }
});

test('W5 0433 cron claim is durable before dispatch and terminal facts survive cold read without replay', async () => {
  const home = await mkdtemp(join(root, 'fire-'));
  const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const store = new CronTaskStore(paths);
  const scheduled: CronTask = { schemaVersion: 1, taskId: 'state-task', message: 'Run once',
    schedule: { type: 'once', runAt: '2026-10-23T00:00:00.000Z' }, status: 'scheduled',
    sessionKey: 'cron:state-task', channelKey: 'cron', projectKey, timezone: 'UTC', revision: 0,
    createdAt: '2026-10-22T00:00:00.000Z', updatedAt: '2026-10-22T00:00:00.000Z',
    nextRunAt: '2026-10-23T00:00:00.000Z' };
  await store.putTask(scheduled);
  const active = new Map<string, CronActiveRun>();
  let dispatches = 0;
  const released: string[] = [];
  const fire = new CronFire({ store, now: () => new Date('2026-10-23T00:00:00.000Z'),
    registerActiveRun: run => active.set(run.runId, run),
    unregisterActiveRun: runId => { const run = active.get(runId); active.delete(runId); return run; },
    getActiveRun: runId => active.get(runId), runTimeoutMs: 60_000, defaultTimezone: 'UTC',
    releaseTaskSession: async task => { released.push(task.taskId); },
    gateway: {
      async *submitTurn(input) {
        dispatches++;
        const cold = new CronTaskStore(paths);
        const claimed = await cold.getTask(scheduled.taskId);
        assert.equal(claimed?.status, 'running');
        assert.equal(claimed?.lastRunId, input.runId);
        assert.equal(claimed?.revision, 1);
        assert.equal(input.sessionKey, scheduled.sessionKey);
        assert.equal(input.projectKey, projectKey);
        assert.deepEqual(await cold.listRuns(), []);
        yield { type: 'turn_started', runId: input.runId };
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      },
      async abortTurn() { assert.fail('Successful run must not abort'); },
      async closeSession() {},
    },
  });
  await fire.runTask(scheduled, 'state-run');
  assert.equal(active.size, 0);
  const cold = new CronTaskStore(paths);
  const [record] = await cold.listRuns();
  assert.equal(record?.schemaVersion, 1);
  assert.equal(record?.runId, 'state-run');
  assert.equal(record?.taskId, scheduled.taskId);
  assert.equal(record?.sessionKey, scheduled.sessionKey);
  assert.equal(record?.projectKey, projectKey);
  assert.equal(record?.outcome, 'completed');
  assert.equal(await cold.getTask(scheduled.taskId), undefined, 'Confirmed one-time task is removed');
  assert.deepEqual(released, [scheduled.taskId]);
  const events = (await readFile(cronRunEventsPath(paths, 'state-run'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(events.map(entry => [entry.schemaVersion, entry.runId, entry.event.type]),
    [[1, 'state-run', 'turn_started'], [1, 'state-run', 'turn_completed']]);
  assert.equal(events[1].event.resultType, 'success');
  assert.equal(dispatches, 1, 'Cold task/history/event reads must not dispatch an external effect');
});
