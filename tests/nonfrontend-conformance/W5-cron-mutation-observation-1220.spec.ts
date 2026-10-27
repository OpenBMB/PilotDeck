import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 1220 Cron update confirmed observation follows original native commit and excludes refusal or conflict', async () => {
  const home = await mkdtemp(join(root!, 'cron-update-observe-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const sink = new RuntimeEntityStore();
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    entityObservationSink: sink, now: () => now, uuid: () => 'observed-update', skipToolCreation: true, logger: { info() {}, warn() {} } });
  const { task } = await runtime.createTask({ message: 'original', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  const query = () => sink.query({ projectId: projectKey, sessionId: task.sessionKey }).records;
  const initial = query(); assert.equal(initial.length, 1);
  const baseline = await new CronTaskStore(runtime.paths).getTask(task.taskId);
  const update = store.updateTask.bind(store); const original = new Error('original native update refusal');
  try {
    for (const refuse of [true, false]) {
      const entered = deferred(), release = deferred();
      store.updateTask = async (...args) => { entered.resolve(); await release.promise; if (refuse) throw original; return update(...args); };
      const pending = runtime.updateTask({ taskId: task.taskId, projectKey, expectedRevision: 0, message: 'updated', schedule: task.schedule });
      const observed = pending.then(value => ({ value }), error => ({ error }));
      try {
        await entered.promise; assert.deepEqual(query(), initial);
        assert.deepEqual(await new CronTaskStore(runtime.paths).getTask(task.taskId), baseline);
        release.resolve(); const result = await observed;
        if (refuse) {
          assert.ok('error' in result); assert.equal(result.error, original); assert.deepEqual(query(), initial);
          assert.deepEqual(await new CronTaskStore(runtime.paths).getTask(task.taskId), baseline);
        } else {
          assert.ok('value' in result); assert.equal(result.value.updated, true);
          const cold = await new CronTaskStore(runtime.paths).getTask(task.taskId); assert.equal(cold?.message, 'updated'); assert.equal(cold?.revision, 1);
          const records = query(); assert.equal(records.length, 2);
          assert.equal(records[1].name, 'cron.task.changed'); assert.equal(records[1].kind, 'mutation');
          assert.deepEqual(records[1].data.entityChange, { entity: { type: 'cron.task', id: task.taskId, owner: 'cron', scope: 'project' },
            action: 'updated', phase: 'confirmed', afterRevision: 1 });
          assert.equal(records[1].correlation.projectId, projectKey); assert.equal(records[1].correlation.sessionId, task.sessionKey);
        }
      } finally { release.resolve(); await observed; }
    }
    store.updateTask = update; const records = query();
    assert.deepEqual(await runtime.updateTask({ taskId: task.taskId, projectKey, expectedRevision: 0, message: 'stale', schedule: task.schedule }),
      { updated: false, reason: 'conflict' });
    assert.deepEqual(query(), records); assert.equal((await store.getTask(task.taskId))?.message, 'updated');
    assert.deepEqual((await runtime.listTasks()).tasks, await new CronTaskStore(runtime.paths).listTasks());
    assert.deepEqual(query(), records);
  } finally { store.updateTask = update; await runtime.stop(); }
});

test('W5 1220 Cron run-now failed child persistence preserves original task and rolls back only child observation and override', async () => {
  const home = await mkdtemp(join(root!, 'cron-run-now-refusal-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); const sink = new RuntimeEntityStore();
  const overrides = new SessionConfigOverrides(); let ids = 0, submits = 0; const closes: string[] = [];
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, sessionOverrides: overrides,
    entityObservationSink: sink, now: () => now, uuid: () => 'child-refusal-' + ++ids, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { submits++; assert.fail('No tick or dispatch'); },
    async abortTurn() { assert.fail('No active run'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  const { task } = await runtime.createTask({ message: 'parent', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  const query = (sessionId: string) => sink.query({ projectId: projectKey, sessionId }).records;
  const records = query(task.sessionKey); const baseline = await store.getTask(task.taskId);
  const original = new Error('original child persistence refusal');
  const put = store.putTask.bind(store); store.putTask = async () => { throw original; };
  try {
    await assert.rejects(runtime.runTaskNow({ taskId: task.taskId }), error => error === original);
    assert.deepEqual(await new CronTaskStore(runtime.paths).listTasks(), [baseline]);
    assert.ok(overrides.get(task.sessionKey)); assert.equal(overrides.get('cron:child-refusal-2'), undefined);
    assert.deepEqual(closes, ['cron:child-refusal-2']); assert.equal(submits, 0);
    assert.deepEqual(query(task.sessionKey), records); assert.deepEqual(query('cron:child-refusal-2'), []);
    store.putTask = put; const result = await runtime.runTaskNow({ taskId: task.taskId });
    assert.deepEqual(result, { started: true, taskId: 'child-refusal-3' });
    assert.deepEqual(await store.getTask(task.taskId), baseline); assert.equal(submits, 0);
    const child = await store.getTask(result.taskId!); assert.equal(child?.schedule.type, 'once');
    assert.equal(child?.nextRunAt, now.toISOString()); assert.equal(child?.message, task.message);
    assert.deepEqual(query(task.sessionKey), records);
    const after = query(child!.sessionKey); assert.equal(after.length, 1);
    assert.equal((after[0].data.entityChange as { entity: { id: string } }).entity.id, result.taskId);
  } finally { store.putTask = put; await runtime.stop(); }
});
