import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import type { CronTaskStorePort } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 Cron optional-lock shutdown preserves unproven running owner and drains scheduled session release after terminal refusal', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-optional-lock-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), native = new CronTaskStore(paths);
  const entered = deferred(), release = deferred(), closeEntered = deferred(), closeRelease = deferred();
  const original = new Error('controlled original terminal receipt refusal');
  const store: CronTaskStorePort = {
    listTasks: native.listTasks.bind(native), putTask: native.putTask.bind(native), updateTask: native.updateTask.bind(native),
    deleteTask: native.deleteTask.bind(native), listRuns: native.listRuns.bind(native), appendRunEvent: native.appendRunEvent.bind(native),
    async appendRun() { entered.resolve(); await release.promise; throw original; },
  };
  assert.equal(store.withTaskExecutionLock, undefined);
  const overrides = new SessionConfigOverrides(), closes: string[] = [];
  let clock = new Date('2026-10-25T00:00:00Z'), ids = 0, submits = 0;
  const runtime = new CronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), store,
    now: () => clock, uuid: () => 'optional-lock-' + ++ids, sessionOverrides: overrides, skipToolCreation: true,
    logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { submits++; yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); closeEntered.resolve(); await closeRelease.promise; } });
  const due = (await runtime.createTask({ message: 'due', schedule: { type: 'once', runAt: '2026-10-25T00:01:00Z' } })).task;
  const future = (await runtime.createTask({ message: 'future', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } })).task;
  const fire = (runtime as unknown as { fire: { drain(): Promise<void> } }).fire;
  const drain = fire.drain.bind(fire), drainEntered = deferred();
  fire.drain = () => { const pending = drain(); drainEntered.resolve(); return pending; };
  let stopping: Promise<void> | undefined;
  try {
    clock = new Date('2026-10-25T00:02:00Z'); await runtime.runTickOnce(); await entered.promise;
    assert.ok(overrides.get(due.sessionKey)); assert.ok(overrides.get(future.sessionKey));
    stopping = runtime.stop(); assert.equal(runtime.stop(), stopping);
    let settled = false;
    const observed = stopping.then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
    await drainEntered.promise; release.resolve(); await closeEntered.promise; await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false); assert.deepEqual(closes, [future.sessionKey]);
    assert.ok(overrides.get(due.sessionKey)); assert.equal(overrides.get(future.sessionKey), undefined);
    closeRelease.resolve(); const failure = await observed;
    assert.ok(failure instanceof AggregateError); assert.deepEqual(failure.errors, [original]);
    const cold = new CronTaskStore(paths), tasks = await cold.listTasks();
    assert.equal(tasks.find(task => task.taskId === due.taskId)?.status, 'running');
    assert.equal(tasks.find(task => task.taskId === future.taskId)?.status, 'scheduled');
    assert.deepEqual(await cold.listRuns(), []); assert.equal(submits, 1); assert.equal(runtime.getActiveRunCount(), 0);
    assert.equal(runtime.getPendingRunCount(), 0); assert.equal(runtime.stop(), stopping);
    t.diagnostic(JSON.stringify({ optionalExecutionLock: false, nativeTaskMutations: true, originalFailurePreserved: true,
      coldRunningRetained: true, coldScheduledRetained: true, terminalHistory: 0, submits,
      runningOverrideRetained: !!overrides.get(due.sessionKey), scheduledOverrideRemoved: !overrides.get(future.sessionKey),
      closedSessions: closes, stopWaitedScheduledClose: true,
      scope: 'No-lock fallback ownership characterization;not multiwriter support,physical release or new repair' }));
  } finally { release.resolve(); closeRelease.resolve(); await (stopping ?? runtime.stop()).catch(() => undefined); }
});
