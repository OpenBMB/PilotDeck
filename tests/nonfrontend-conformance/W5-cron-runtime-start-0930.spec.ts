import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 0930 Cron runtime stop drains admitted startup before final session override cleanup', async () => {
  const home = await mkdtemp(join(root, 'cron-runtime-start-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const overrides = new SessionConfigOverrides(); const closes: string[] = []; let starts = 0;
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => now, uuid: () => 'held-start', sessionOverrides: overrides, skipToolCreation: true,
    logger: { info(message) { if (message === 'cron runtime started') starts++; }, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch during startup stop'); }, async abortTurn() {},
    async closeSession(input) { closes.push(input.reason ?? ''); } });
  const created = await runtime.createTask({ projectKey, message: 'future task', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' },
    sessionKey: 'origin', channelKey: 'test' });
  const sessionKey = created.task.sessionKey; assert.ok(overrides.get(sessionKey)); closes.length = 0;
  const read = store.listTasks.bind(store); let reads = 0, entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.listTasks = async () => { const tasks = await read(); if (++reads === 1) { entered(); await gate; } return tasks; };
  const starting = runtime.start(); const observed = starting.then(() => undefined, error => error);
  try {
    await began; const stopping = runtime.stop(); assert.equal(runtime.stop(), stopping);
    let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); const stoppedBeforeRelease = settled;
    release(); await observed; await stopping;
    assert.equal(overrides.get(sessionKey), undefined, 'Resumed startup cannot retain an override after final cleanup');
    assert.equal(stoppedBeforeRelease, false, 'Stop must wait for admitted original startup');
    assert.equal(starts, 0); assert.deepEqual(closes, ['cron/task-finished']);
  } finally { release(); await observed; await runtime.stop(); }
});

test('W5 0930 Cron runtime concurrent startup preserves original refusal and retries the same owner', async () => {
  const home = await mkdtemp(join(root, 'cron-runtime-start-retry-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const read = store.listTasks.bind(store);
  const original = new Error('original runtime initialization refusal'); let entered!: () => void, release!: () => void, reads = 0, starts = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.listTasks = async () => { if (++reads === 1) { entered(); await gate; throw original; } return read(); };
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    skipToolCreation: true, logger: { info(message) { if (message === 'cron runtime started') starts++; }, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('Empty store'); }, async abortTurn() {}, async closeSession() {} });
  const starting = runtime.start(); const observed = starting.then(() => undefined, error => error);
  try {
    await began; assert.equal(runtime.start(), starting); release(); assert.equal(await observed, original); assert.equal(starts, 0);
    await runtime.start(); const completedReads = reads; assert.equal(starts, 1); await runtime.start(); assert.equal(reads, completedReads);
  } finally { release(); await observed; await runtime.stop(); }
});

test('W5 0930 Cron runtime stop waits pending startup refusal and preserves original caller Error', async () => {
  const home = await mkdtemp(join(root, 'cron-runtime-start-refusal-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const read = store.listTasks.bind(store);
  const original = new Error('original pending runtime initialization refusal'); let entered!: () => void, release!: () => void, reads = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.listTasks = async () => { if (++reads === 1) { entered(); await gate; throw original; } return read(); };
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('Empty store'); }, async abortTurn() {}, async closeSession() {} });
  const starting = runtime.start(); const observed = starting.then(() => undefined, error => error);
  try {
    await began; assert.equal(runtime.start(), starting); const stopping = runtime.stop(); let settled = false;
    void stopping.then(() => { settled = true; }); await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    await assert.rejects(runtime.start(), /draining/); release(); assert.equal(await observed, original); await stopping;
  } finally { release(); await observed; await runtime.stop(); }
});

test('W5 0930 Cron runtime stop waits admitted policy refresh before final release', async () => {
  const home = await mkdtemp(join(root, 'cron-runtime-policy-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const overrides = new SessionConfigOverrides();
  let entered!: () => void, release!: () => void; const closes: string[] = [];
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    uuid: () => 'held-policy', sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch during stop'); }, async abortTurn() {},
    async closeSession(input) { closes.push(input.reason ?? ''); if (input.reason === 'cron/unattended-policy-refresh') { entered(); await gate; } } });
  const created = await runtime.createTask({ projectKey, message: 'future task', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  const starting = runtime.start(); const observed = starting.then(() => undefined, error => error);
  try {
    await began; const stopping = runtime.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); assert.ok(overrides.get(created.task.sessionKey));
    release(); const error = await observed; assert.ok(error instanceof Error); assert.match(error.message, /draining/); await stopping;
    assert.equal(overrides.get(created.task.sessionKey), undefined); assert.deepEqual(closes, ['cron/unattended-policy-refresh', 'cron/task-finished']);
  } finally { release(); await observed; await runtime.stop(); }
});
