import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronScheduler } from '../../src/cron/runtime/CronScheduler.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 1030 Cron startup failure waits every admitted native recalculation write before stop', async () => {
  const home = await mkdtemp(join(root, 'cron-recalculation-settle-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  for (const taskId of ['one', 'two']) await store.putTask({ schemaVersion: 1, taskId, message: taskId,
    schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' }, status: 'scheduled', sessionKey: 'cron:' + taskId,
    channelKey: 'cron', projectKey, createdAt: now.toISOString(), updatedAt: now.toISOString(), revision: 0 });
  const update = store.updateTask.bind(store); const original = new Error('original first recalculation refusal');
  let entered!: () => void, release!: () => void, admitted = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.updateTask = async (...args) => { if (++admitted === 1) throw original; entered(); await gate; return update(...args); };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden',
    activeRunCount: () => 0, fire: { async runTask() { assert.fail('Future tasks'); } } as never, logger: { warn() {} } });
  let startupSettled = false; const starting = scheduler.start();
  const observed = starting.then(() => { startupSettled = true; }, error => { startupSettled = true; return error; });
  try {
    await began; const stopping = scheduler.stop(); let stopSettled = false; void stopping.then(() => { stopSettled = true; });
    await new Promise(resolve => setImmediate(resolve)); const startupEarly = startupSettled, stopEarly = stopSettled;
    release(); assert.equal(await observed, original); await stopping;
    assert.equal(stopEarly, false, 'Stop must wait the other original recalculation write after its sibling refuses');
    assert.equal(startupEarly, false, 'Startup cannot settle while another admitted recalculation remains pending');
    assert.equal(admitted, 2); const tasks = await store.listTasks(); assert.deepEqual(tasks.map(task => task.revision).sort(), [0, 1]);
  } finally { release(); await observed; await scheduler.stop(); }
});

test('W5 1030 Cron recalculation preserves first temporal falsy refusal and retries after all siblings settle', async () => {
  const home = await mkdtemp(join(root, 'cron-recalculation-retry-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  for (const taskId of ['one', 'two']) await store.putTask({ schemaVersion: 1, taskId, message: taskId,
    schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' }, status: 'scheduled', sessionKey: 'cron:' + taskId,
    channelKey: 'cron', projectKey, createdAt: now.toISOString(), updatedAt: now.toISOString(), revision: 0 });
  const update = store.updateTask.bind(store); let admitted = 0, entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.updateTask = async (...args) => { const index = admitted++; if (index === 0) { entered(); await gate; throw new Error('later sibling refusal'); }
    if (index === 1) throw undefined; return update(...args); };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden',
    activeRunCount: () => 0, fire: { async runTask() { assert.fail('Future tasks'); } } as never, logger: { warn() {} } });
  let settled = false; const starting = scheduler.start();
  const observed = starting.then(() => ({ rejected: false, error: null as unknown }), error => ({ rejected: true, error }));
  void observed.then(() => { settled = true; });
  try {
    await began; assert.equal(scheduler.start(), starting); await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    release(); assert.deepEqual(await observed, { rejected: true, error: undefined });
    await scheduler.start(); assert.equal(admitted, 4); assert.deepEqual((await store.listTasks()).map(task => task.revision), [1, 1]);
    await scheduler.start(); assert.equal(admitted, 4);
  } finally { release(); await observed; await scheduler.stop(); }
});
