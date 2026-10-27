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
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};

async function fixture() {
  const home = await mkdtemp(join(root!, 'cron-stop-failure-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const overrides = new SessionConfigOverrides(); const closes: string[] = [];
  let clock = new Date('2026-10-23T00:00:00Z'), ids = 0;
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => clock, uuid: () => 'failure-' + ++ids, sessionOverrides: overrides,
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { yield { type: 'turn_completed' as const, usage: {}, resultType: 'success' as const, finishReason: 'completed' }; },
    async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
  const { task } = await runtime.createTask({ message: 'due', schedule: { type: 'once', runAt: '2026-10-23T00:01:00Z' } });
  const entered = deferred(), release = deferred(); const original = new Error('original run record refusal');
  store.appendRun = async () => { entered.resolve(); await release.promise; throw original; };
  clock = new Date('2026-10-23T00:02:00Z');
  await runtime.runTickOnce(); await entered.promise;
  return { runtime, store, overrides, closes, task, entered, release, original, home, projectKey };
}

test('W5 1140 Cron failed fire drain still clears original retained task session before stop rejects', async t => {
  const f = await fixture();
  try {
    assert.ok(f.overrides.get(f.task.sessionKey));
    const stopping = f.runtime.stop(); assert.equal(f.runtime.stop(), stopping);
    const observed = stopping.then(() => undefined, error => error);
    await new Promise(resolve => setImmediate(resolve)); f.release.resolve();
    const failure = await observed;
    assert.ok(failure instanceof AggregateError); assert.deepEqual(failure.errors, [f.original]);
    const tasks = await new CronTaskStore(resolveCronPaths({ pilotHome: f.home, projectKey: f.projectKey })).listTasks();
    assert.equal(tasks[0]?.status, 'running'); assert.equal(f.runtime.getActiveRunCount(), 0);
    t.diagnostic(JSON.stringify({ failure: failure.message, persistedStatus: tasks[0]?.status,
      overrideRetained: !!f.overrides.get(f.task.sessionKey), closes: f.closes }));
    assert.equal(f.overrides.get(f.task.sessionKey), undefined, 'Original task override must be cleared even when fire drain refuses');
    assert.deepEqual(f.closes, [f.task.sessionKey]);
  } finally { f.release.resolve(); await f.runtime.stop().catch(() => undefined); }
});

test('W5 1140 Cron failed fire drain waits original admitted create before stop rejection and final cleanup', async t => {
  const f = await fixture(); const entered = deferred(), release = deferred(); const put = f.store.putTask.bind(f.store);
  f.store.putTask = async task => { entered.resolve(); await release.promise; await put(task); };
  const creating = f.runtime.createTask({ message: 'held future', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  try {
    await entered.promise;
    const stopping = f.runtime.stop(); let settled = false;
    const observed = stopping.then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
    await new Promise(resolve => setImmediate(resolve)); f.release.resolve();
    await new Promise(resolve => setImmediate(resolve)); const early = settled;
    release.resolve(); const { task } = await creating; const failure = await observed;
    assert.ok(failure instanceof AggregateError); assert.deepEqual(failure.errors, [f.original]);
    const tasks = await new CronTaskStore(resolveCronPaths({ pilotHome: f.home, projectKey: f.projectKey })).listTasks();
    assert.equal(tasks.length, 2); assert.ok(tasks.some(row => row.taskId === task.taskId));
    t.diagnostic(JSON.stringify({ stopRejectedWhileCreateHeld: early, persistedTasks: tasks.length,
      originalOverrideRetained: !!f.overrides.get(f.task.sessionKey), createOverrideRetained: !!f.overrides.get(task.sessionKey), closes: f.closes }));
    assert.equal(early, false, 'Failed fire drain must not bypass original admitted create settlement');
    assert.equal(f.overrides.get(task.sessionKey), undefined);
  } finally { release.resolve(); f.release.resolve(); await creating; await f.runtime.stop().catch(() => undefined); }
});

test('W5 1140 Cron shutdown preserves simultaneous scheduler and fire failures after session cleanup', async () => {
  const f = await fixture();
  const scheduler = (f.runtime as unknown as { scheduler: { stop(): Promise<void> } }).scheduler;
  const stop = scheduler.stop.bind(scheduler);
  scheduler.stop = () => { throw undefined; };
  try {
    const stopping = f.runtime.stop();
    const observed = stopping.then(() => undefined, error => error);
    await new Promise(resolve => setImmediate(resolve));
    f.release.resolve();
    const failure = await observed;
    assert.ok(failure instanceof AggregateError);
    assert.equal(failure.errors.length, 2);
    assert.equal(failure.errors[0], undefined);
    assert.ok(failure.errors[1] instanceof AggregateError);
    assert.deepEqual(failure.errors[1].errors, [f.original]);
    assert.equal(f.overrides.get(f.task.sessionKey), undefined);
    assert.deepEqual(f.closes, [f.task.sessionKey]);
  } finally {
    f.release.resolve(); scheduler.stop = stop;
    await stop(); await f.runtime.stop().catch(() => undefined);
  }
});
