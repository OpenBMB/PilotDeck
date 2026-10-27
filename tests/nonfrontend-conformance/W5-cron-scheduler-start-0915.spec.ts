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

test('W5 0915 Cron scheduler retries original failed startup read on the same owner', async () => {
  const home = await mkdtemp(join(root, 'cron-scheduler-retry-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const originalRead = store.listTasks.bind(store);
  const original = new Error('original cron startup read refusal'); let reads = 0, effects = 0;
  store.listTasks = async () => { if (++reads === 1) throw original; return originalRead(); };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden', activeRunCount: () => 0,
    fire: { async runTask() { effects++; } } as never, logger: { warn() {} } });
  try {
    await assert.rejects(scheduler.start(), error => error === original); assert.equal(effects, 0);
    await scheduler.start(); assert.equal(reads, 2, 'Same scheduler must retry failed original initialization');
    await scheduler.start(); assert.equal(reads, 2);
  } finally { await scheduler.stop(); }
});

test('W5 0915 Cron scheduler concurrent start and stop await original pending startup refusal', async () => {
  const home = await mkdtemp(join(root, 'cron-scheduler-start-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); let entered!: () => void, release!: () => void, reads = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const original = new Error('original pending cron startup refusal'); store.listTasks = async () => { reads++; entered(); await gate; throw original; };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden', activeRunCount: () => 0,
    fire: { async runTask() { assert.fail('No fire after startup refusal'); } } as never, logger: { warn() {} } });
  const first = scheduler.start(); const observed = first.then(() => undefined, error => error); let secondResult: Promise<unknown> | undefined;
  let secondEarly = false, stopEarly = false;
  try {
    await began; const second = scheduler.start(); secondResult = second.then(() => { secondEarly = true; }, error => { secondEarly = true; return error; });
    const stopping = scheduler.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); const secondBeforeRelease = secondEarly; stopEarly = settled;
    release(); assert.equal(await observed, original); const secondError = await secondResult; await stopping;
    assert.equal(secondBeforeRelease, false, 'Concurrent start cannot report readiness while original startup remains pending');
    assert.equal(secondError, original); assert.equal(stopEarly, false, 'Stop must drain original startup before settling'); assert.equal(reads, 1);
  } finally { release(); await observed; await secondResult; await scheduler.stop(); }
});

test('W5 0915 Cron scheduler shares successful original startup and stops without a late timer acquisition', async () => {
  const home = await mkdtemp(join(root, 'cron-scheduler-success-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const originalRead = store.listTasks.bind(store);
  let entered!: () => void, release!: () => void, reads = 0, timers = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.listTasks = async () => { reads++; const tasks = await originalRead(); entered(); await gate; return tasks; };
  const scheduler = new CronScheduler({ config: defaultCronConfig(), store, now: () => now, uuid: () => 'forbidden', activeRunCount: () => 0,
    fire: { async runTask() { assert.fail('No fire after stop'); } } as never, logger: { warn() {} } });
  const originalTimer = globalThis.setTimeout;
  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => { timers++; return originalTimer(...args); }) as typeof setTimeout;
  const starting = scheduler.start();
  try {
    await began; assert.equal(scheduler.start(), starting); const stopping = scheduler.stop(); assert.equal(scheduler.stop(), stopping);
    let settled = false; void stopping.then(() => { settled = true; }); await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    release(); await starting; await stopping; assert.equal(timers, 0); assert.equal(reads, 1);
    await scheduler.start(); assert.equal(reads, 1); assert.equal(timers, 0);
  } finally { release(); await starting; await scheduler.stop(); globalThis.setTimeout = originalTimer; }
});
