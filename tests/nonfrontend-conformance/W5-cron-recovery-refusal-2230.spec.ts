import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import type { CronTask } from '../../src/cron/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2230 native Cron recovery task write refusal retains committed unknown receipt and retry never appends or replays again', async () => {
  const home = await mkdtemp(join(root, 'cron-recovery-refusal-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
  const task: CronTask = { schemaVersion: 1, taskId: 'original-task', message: 'Original task', status: 'running', projectKey,
    sessionKey: 'cron:original-task', channelKey: 'cron', revision: 7, timezone: 'UTC',
    schedule: { type: 'once', runAt: '2026-10-22T00:00:00Z' }, nextRunAt: '2026-10-22T00:00:00Z',
    createdAt: '2026-10-21T00:00:00.000Z', updatedAt: '2026-10-22T00:00:00.000Z', lastRunId: 'original-run' };
  await store.putTask(task);
  const originalTask = await store.getTask(task.taskId); assert.ok(originalTask);
  const before = await readFile(paths.tasksFile, 'utf8'), mtime = (await stat(paths.tasksFile)).mtimeMs;
  const original = new Error('original recovery task write refusal'), put = store.putTask.bind(store);
  let entered!: () => void, release!: () => void, writes = 0, effects = 0;
  const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  store.putTask = async value => { if (++writes === 1) { entered(); await gate; throw original; } await put(value); };
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('Recovery cannot dispatch'); }, async abortTurn() {}, async closeSession() {} });
  const starting = runtime.start(), observed = starting.then(() => undefined, error => error);
  try {
    await began; assert.equal(runtime.start(), starting);
    assert.equal(await readFile(paths.tasksFile, 'utf8'), before); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
    const history = await new CronTaskStore(paths).listRuns();
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'original-run'); assert.equal(history[0].outcome, 'result_unknown');
    assert.equal(history[0].error?.code, 'cron_run_interrupted');
    const historyBytes = await readFile(paths.runHistoryFile, 'utf8'), historyMtime = (await stat(paths.runHistoryFile)).mtimeMs;
    release(); assert.equal(await observed, original);
    assert.equal(await readFile(paths.tasksFile, 'utf8'), before); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
    await runtime.start(); await runtime.runTickOnce();
    assert.deepEqual(await new CronTaskStore(paths).getTask(task.taskId), { ...originalTask, status: 'result_unknown', updatedAt: now.toISOString() });
    assert.deepEqual(await store.listRuns(), history); assert.equal(await readFile(paths.runHistoryFile, 'utf8'), historyBytes);
    assert.equal((await stat(paths.runHistoryFile)).mtimeMs, historyMtime); assert.equal(writes, 2); assert.equal(effects, 0);
  } finally { release(); await observed; await runtime.stop(); }
});
