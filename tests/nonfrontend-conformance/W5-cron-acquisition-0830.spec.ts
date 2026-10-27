import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 0830 Cron project registration failure retries and activates the original acquired runtime', async () => {
  const home = await mkdtemp(join(root, 'cron-registration-retry-')); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const taskStore = new CronTaskStore(paths);
  const original = new Error('original project marker refusal'); let creates = 0, records = 0, starts = 0, effects = 0;
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
    logger: { info(message) { if (message === 'cron runtime started') starts++; }, warn() {} },
    cronStorageProvider: { create() { creates++; return { paths, taskStore }; }, async migrateLegacy() {},
      async listProjectKeys() { return [projectKey]; }, async recordProjectKey() { if (++records === 1) throw original; } } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    await assert.rejects(manager.start(), error => error === original); assert.equal(starts, 0); assert.equal(effects, 0);
    await manager.start(); await manager.start();
    assert.equal(creates, 1, 'Retry retains the original acquired runtime');
    assert.equal(records, 2, 'A failed original registration must be retried before readiness');
    assert.equal(starts, 1, 'Successful reentry activates the original runtime once'); assert.equal(effects, 0);
  } finally { await manager.stop(); }
});

test('W5 0830 Cron shutdown drains admitted project registration before settling and forbids late activation', async () => {
  for (const fail of [false, true]) {
    const home = await mkdtemp(join(root, 'cron-registration-drain-')); const projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }); const taskStore = new CronTaskStore(paths);
    const original = new Error('original pending marker refusal'); let entered!: () => void, release!: () => void;
    const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
    let creates = 0, starts = 0, effects = 0;
    const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
      logger: { info(message) { if (message === 'cron runtime started') starts++; }, warn() {} },
      cronStorageProvider: { create() { creates++; return { paths, taskStore }; }, async migrateLegacy() {},
        async listProjectKeys() { return [projectKey]; }, async recordProjectKey() { entered(); await gate; if (fail) throw original; } } });
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    const starting = manager.start(); const observed = starting.then(() => undefined, error => error);
    let settledBeforeRegistration = false;
    try {
      await began; const stopping = manager.stop(); assert.equal(manager.stop(), stopping);
      let settled = false; void stopping.then(() => { settled = true; });
      await new Promise(resolve => setImmediate(resolve)); settledBeforeRegistration = settled;
      await assert.rejects(manager.listTasks({ projectKey }), /draining/);
      release(); const error = await observed; await stopping;
      if (fail) assert.equal(error, original); else { assert.ok(error instanceof Error); assert.match(error.message, /draining/); }
      assert.equal(creates, 1); assert.equal(starts, 0); assert.equal(effects, 0);
    } finally { release(); await observed; await manager.stop(); }
    assert.equal(settledBeforeRegistration, false, 'Shutdown must wait for original project registration settlement');
  }
});

test('W5 0830 concurrent Cron project acquisition shares registration result and retries the same owner', async () => {
  const home = await mkdtemp(join(root, 'cron-registration-shared-')); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const taskStore = new CronTaskStore(paths);
  const original = new Error('original shared marker refusal'); let entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  let creates = 0, records = 0, effects = 0, starts = 0;
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
    logger: { info(message) { if (message === 'cron runtime started') starts++; }, warn() {} },
    cronStorageProvider: { create() { creates++; return { paths, taskStore }; }, async migrateLegacy() {},
      async listProjectKeys() { return [projectKey]; }, async recordProjectKey() { if (++records === 1) { entered(); await gate; throw original; } } } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  const first = manager.listTasks({ projectKey }); const firstResult = first.then(() => undefined, error => error);
  let secondResult: Promise<unknown> | undefined;
  try {
    await began; let secondSettled = false;
    secondResult = manager.listTasks({ projectKey }).then(() => { secondSettled = true; return undefined; }, error => { secondSettled = true; return error; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(secondSettled, false);
    assert.equal(creates, 1); assert.equal(records, 1); release();
    assert.equal(await firstResult, original); assert.equal(await secondResult, original);
    await manager.listTasks({ projectKey }); assert.equal(records, 2); assert.equal(starts, 0);
    await manager.start(); await manager.start(); assert.equal(starts, 1); assert.equal(records, 2); assert.equal(creates, 1); assert.equal(effects, 0);
  } finally { release(); await Promise.allSettled([firstResult, ...(secondResult ? [secondResult] : [])]); await manager.stop(); }
});

test('W5 0830 Cron activation failure retains registration and retries original runtime without reacquisition', async () => {
  const home = await mkdtemp(join(root, 'cron-activation-retry-')); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const taskStore = new CronTaskStore(paths);
  const listTasks = taskStore.listTasks.bind(taskStore); const original = new Error('original activation read refusal');
  let reads = 0, creates = 0, records = 0, starts = 0, effects = 0;
  taskStore.listTasks = async () => { if (++reads === 1) throw original; return listTasks(); };
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
    logger: { info(message) { if (message === 'cron runtime started') starts++; }, warn() {} },
    cronStorageProvider: { create() { creates++; return { paths, taskStore }; }, async migrateLegacy() {},
      async listProjectKeys() { return [projectKey]; }, async recordProjectKey() { records++; } } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    await assert.rejects(manager.start(), error => error === original); assert.equal(starts, 0);
    await manager.start(); await manager.start(); assert.equal(starts, 1); assert.equal(creates, 1); assert.equal(records, 1); assert.equal(effects, 0);
  } finally { await manager.stop(); }
});
