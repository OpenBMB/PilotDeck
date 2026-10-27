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

test('W5 0950 Cron scheduler stop waits every admitted manual native read before settlement', async () => {
  const home = await mkdtemp(join(root, 'cron-manual-tick-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const read = store.listTasks.bind(store);
  let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; }); let reads = 0;
  store.listTasks = async () => { const tasks = await read(); reads++; entered(); await gate; return tasks; };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden',
    activeRunCount: () => 0, fire: { async runTask() { assert.fail('Empty store'); } } as never, logger: { warn() {} } });
  const ticking = scheduler.runTickOnce();
  try {
    await began; const stopping = scheduler.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); const settledBeforeRead = settled;
    release(); await ticking; await stopping;
    assert.equal(settledBeforeRead, false, 'Stop cannot finish while admitted manual native read remains pending');
    await scheduler.runTickOnce(); assert.equal(reads, 1, 'Stopped scheduler does not admit another native read');
  } finally { release(); await ticking; await scheduler.stop(); }
});

test('W5 0950 Cron scheduler stop waits both concurrent manual reads and original refusal', async () => {
  const home = await mkdtemp(join(root, 'cron-manual-tick-both-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const read = store.listTasks.bind(store);
  const releases: (() => void)[] = []; let entered!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
  const original = new Error('original manual read refusal'); let reads = 0;
  store.listTasks = async () => { const index = reads++; const tasks = await read(); const gate = new Promise<void>(resolve => { releases[index] = resolve; });
    if (releases.filter(Boolean).length === 2) entered(); await gate; if (index === 1) throw original; return tasks; };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden',
    activeRunCount: () => 0, fire: { async runTask() { assert.fail('Empty store'); } } as never, logger: { warn() {} } });
  const first = scheduler.runTickOnce(); const second = scheduler.runTickOnce(); const observed = second.then(() => undefined, error => error);
  try {
    await began; const stopping = scheduler.stop(); assert.equal(scheduler.stop(), stopping); let settled = false;
    void stopping.then(() => { settled = true; }); releases[0](); await first; await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    releases[1](); assert.equal(await observed, original); await stopping; await scheduler.runTickOnce(); assert.equal(reads, 2);
  } finally { releases.forEach(release => release()); await Promise.allSettled([first, observed]); await scheduler.stop(); }
});

test('W5 0950 Cron scheduler stop drains an admitted native delay write without later dispatch', async () => {
  const home = await mkdtemp(join(root, 'cron-manual-delay-write-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  await store.putTask({ schemaVersion: 1, taskId: 'due', message: 'due task', schedule: { type: 'once', runAt: now.toISOString() },
    status: 'scheduled', sessionKey: 'cron:due', channelKey: 'cron', projectKey, createdAt: now.toISOString(), updatedAt: now.toISOString(), nextRunAt: now.toISOString(), revision: 0 });
  const update = store.updateTask.bind(store); let entered!: () => void, release!: () => void, fires = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.updateTask = async (...args) => { entered(); await gate; return update(...args); };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden',
    activeRunCount: () => 1, fire: { async runTask() { fires++; } } as never, logger: { warn() {} } });
  const ticking = scheduler.runTickOnce();
  try {
    await began; const stopping = scheduler.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); release(); await ticking; await stopping;
    assert.equal(fires, 0); const task = (await store.listTasks())[0]; assert.equal(task.revision, 1); assert.equal(task.nextRunAt, '2026-10-23T00:01:00.000Z');
  } finally { release(); await ticking; await scheduler.stop(); }
});

test('W5 0950 Cron timer tick uses the same drain and cannot reschedule after stop', async () => {
  const home = await mkdtemp(join(root, 'cron-timer-tick-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const read = store.listTasks.bind(store);
  let entered!: () => void, release!: () => void, reads = 0; const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  store.listTasks = async () => { const tasks = await read(); if (++reads === 2) { entered(); await gate; } return tasks; };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden',
    activeRunCount: () => 0, fire: { async runTask() { assert.fail('Empty store'); } } as never, logger: { warn() {} } });
  try {
    await scheduler.start(); scheduler.poke(); await began; const stopping = scheduler.stop(); let settled = false;
    void stopping.then(() => { settled = true; }); await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    release(); await stopping; scheduler.poke(); await scheduler.runTickOnce();
    await new Promise(resolve => setTimeout(resolve, 300)); assert.equal(reads, 2);
  } finally { release(); await scheduler.stop(); }
});
