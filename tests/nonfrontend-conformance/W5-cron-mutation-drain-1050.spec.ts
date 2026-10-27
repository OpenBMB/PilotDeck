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

test('W5 1050 Cron runtime stop waits admitted create persistence before final override cleanup', async () => {
  const home = await mkdtemp(join(root, 'cron-create-mutation-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const overrides = new SessionConfigOverrides();
  let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; }); const put = store.putTask.bind(store);
  store.putTask = async task => { entered(); await gate; await put(task); };
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    uuid: () => 'pending-create', sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch'); }, async abortTurn() {}, async closeSession() {} });
  const creating = runtime.createTask({ message: 'future task', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  try {
    await began; assert.ok(overrides.get('cron:pending-create')); const stopping = runtime.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); const stopEarly = settled;
    release(); const { task } = await creating; await stopping;
    assert.equal(overrides.get(task.sessionKey), undefined, 'Final shutdown cleanup must see the admitted persisted task');
    assert.equal(stopEarly, false, 'Stop must wait admitted original create persistence');
    assert.deepEqual((await store.listTasks()).map(row => row.taskId), [task.taskId]);
  } finally { release(); await creating; await runtime.stop(); }
});

test('W5 1050 Cron runtime stop drains admitted native update and delete before final enumeration', async () => {
  for (const mode of ['update', 'delete'] as const) {
    const home = await mkdtemp(join(root, 'cron-' + mode + '-drain-')); const projectKey = join(home, 'project');
    const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const overrides = new SessionConfigOverrides();
    const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
      uuid: () => 'pending-' + mode, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch'); }, async abortTurn() {}, async closeSession() {} });
    const { task } = await runtime.createTask({ message: 'before', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
    let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; }); const update = store.updateTask.bind(store), remove = store.deleteTask.bind(store);
    store.updateTask = async (...args) => { entered(); await gate; return update(...args); };
    store.deleteTask = async (...args) => { entered(); await gate; return remove(...args); };
    const pending = mode === 'update' ? runtime.updateTask({ taskId: task.taskId, projectKey, expectedRevision: 0, message: 'after', schedule: task.schedule })
      : runtime.deleteTask({ taskId: task.taskId });
    try {
      await began; const stopping = runtime.stop(); let settled = false; void stopping.then(() => { settled = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); release(); await pending; await stopping;
      const tasks = await store.listTasks(); assert.equal(tasks.length, mode === 'update' ? 1 : 0);
      if (mode === 'update') { assert.equal(tasks[0].message, 'after'); assert.equal(tasks[0].revision, 1); }
      assert.equal(overrides.get(task.sessionKey), undefined);
    } finally { release(); await pending; await runtime.stop(); }
  }
});

test('W5 1050 Cron runtime drains original create refusal and retains caller Error before stop settles', async () => {
  const home = await mkdtemp(join(root, 'cron-create-refusal-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const overrides = new SessionConfigOverrides();
  const original = new Error('original admitted create refusal'); let entered!: () => void, release!: () => void, closes = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.putTask = async () => { entered(); await gate; throw original; };
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    uuid: () => 'refused-create', sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch'); }, async abortTurn() {}, async closeSession() { closes++; } });
  const pending = runtime.createTask({ message: 'future', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  const observed = pending.then(() => undefined, error => error);
  try {
    await began; assert.ok(overrides.get('cron:refused-create')); const stopping = runtime.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); release(); assert.equal(await observed, original); await stopping;
    assert.equal(overrides.get('cron:refused-create'), undefined); assert.deepEqual(await store.listTasks(), []); assert.equal(closes, 1);
  } finally { release(); await observed; await runtime.stop(); }
});

test('W5 1050 Cron runtime waits admitted run-now read and prevents post-stop child creation', async () => {
  const home = await mkdtemp(join(root, 'cron-run-now-drain-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); let ids = 0;
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    uuid: () => 'task-' + ++ids, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch'); }, async abortTurn() {}, async closeSession() {} });
  const { task } = await runtime.createTask({ message: 'future', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  const read = store.listTasks.bind(store); let reads = 0, entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  store.listTasks = async () => { const tasks = await read(); if (++reads === 1) { entered(); await gate; } return tasks; };
  const pending = runtime.runTaskNow({ taskId: task.taskId }); const observed = pending.then(() => undefined, error => error);
  try {
    await began; const stopping = runtime.stop(); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); release();
    const error = await observed; assert.ok(error instanceof Error); assert.match(error.message, /draining/); await stopping;
    assert.equal(ids, 1); assert.deepEqual((await store.listTasks()).map(row => row.taskId), [task.taskId]);
  } finally { release(); await observed; await runtime.stop(); }
});
