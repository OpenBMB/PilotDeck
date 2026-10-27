import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const now = new Date('2026-10-25T00:00:00Z');
async function fixture(schedules: Record<string, unknown>[]) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-unknown-schedule-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); await mkdir(paths.projectDir, { recursive: true });
  const tasks = schedules.map((schedule, index) => ({ schemaVersion: 1, taskId: `original-${index}`, message: 'Original',
    status: 'scheduled', schedule, sessionKey: `cron:original-${index}`, channelKey: 'cron', projectKey, revision: 7,
    scheduleComputationVersion: 999, createdAt: now.toISOString(), updatedAt: now.toISOString(), nextRunAt: '2099-01-01T00:00:00Z' }));
  await writeFile(paths.tasksFile, JSON.stringify({ schemaVersion: 1, tasks }));
  const store = new CronTaskStore(paths), closes: string[] = [];
  let submits = 0;
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => now, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { submits++; assert.fail('No scheduled timer dispatch'); },
    async abortTurn() { assert.fail('No active run'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  return { paths, store, runtime, closes, submits: () => submits };
}

test('W5 native public Cron startup recomputes future cache version and retains unknown schedule type as cron input', async t => {
  const f = await fixture([{ type: 'cron', expression: '* * * * *' }, { type: 'future_schedule', expression: '* * * * *' }]);
  const before = await readFile(f.paths.tasksFile, 'utf8'), beforeMtime = (await stat(f.paths.tasksFile)).mtimeMs;
  try {
    const cold = await f.store.listTasks();
    assert.equal(cold[1].schedule.type, 'future_schedule');
    for (const task of cold) { assert.equal(task.revision, 7); assert.equal(task.scheduleComputationVersion, undefined); }
    assert.equal(await readFile(f.paths.tasksFile, 'utf8'), before); assert.equal((await stat(f.paths.tasksFile)).mtimeMs, beforeMtime);
    await f.runtime.start();
    const listed = await f.runtime.listTasks({ includeHistory: true });
    assert.deepEqual(listed.recentRuns, []); assert.equal(listed.tasks.length, 2);
    for (const task of listed.tasks) {
      assert.equal(task.revision, 8); assert.equal(task.scheduleComputationVersion, 3);
      assert.equal(task.nextRunAt, '2026-10-25T00:01:00.000Z'); assert.equal(task.status, 'scheduled');
    }
    assert.equal(listed.tasks.find(task => task.taskId === 'original-1')?.schedule.type, 'future_schedule');
    const raw = JSON.parse(await readFile(f.paths.tasksFile, 'utf8'));
    assert.equal(raw.tasks.find((task: { taskId: string }) => task.taskId === 'original-1').schedule.type, 'future_schedule');
    const after = await readFile(f.paths.tasksFile); await f.runtime.stop();
    assert.ok((await readFile(f.paths.tasksFile)).equals(after)); assert.equal(f.submits(), 0);
    assert.deepEqual(f.closes, ['cron:original-0', 'cron:original-1', 'cron:original-0', 'cron:original-1']);
    t.diagnostic(JSON.stringify({ coldFutureCacheVersion: 'omitted without write', startupVersion: 3, revisions: [8, 8],
      nextRunAt: listed.tasks[0].nextRunAt, unknownSchedule: 'retained and interpreted by cron fallback', submits: f.submits(), closes: f.closes }));
  } finally { await f.runtime.stop(); }
});

test('W5 native unknown schedule without expression survives cold query but public startup refuses without rewrite or dispatch', async t => {
  const f = await fixture([{ type: 'future_schedule' }]);
  const before = await readFile(f.paths.tasksFile), beforeMtime = (await stat(f.paths.tasksFile)).mtimeMs;
  try {
    assert.equal((await f.runtime.listTasks()).tasks[0].schedule.type, 'future_schedule');
    await assert.rejects(f.runtime.start(), error => error instanceof TypeError && /trim/.test(error.message));
    assert.ok((await readFile(f.paths.tasksFile)).equals(before)); assert.equal((await stat(f.paths.tasksFile)).mtimeMs, beforeMtime);
    await f.runtime.stop();
    assert.ok((await readFile(f.paths.tasksFile)).equals(before)); assert.equal((await stat(f.paths.tasksFile)).mtimeMs, beforeMtime);
    assert.equal((await f.store.listTasks())[0].revision, 7); assert.equal(f.submits(), 0);
    assert.deepEqual(f.closes, ['cron:original-0', 'cron:original-0']);
    t.diagnostic(JSON.stringify({ coldUnknownSchedule: 'retained', startup: 'TypeError expression.trim',
      originalBytesAndMtimeUnchanged: true, submits: f.submits(), closes: f.closes }));
  } finally { await f.runtime.stop(); }
});
