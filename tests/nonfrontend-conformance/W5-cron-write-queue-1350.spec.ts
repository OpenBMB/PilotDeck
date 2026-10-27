import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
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
type NativeWriter = { writeTaskFile(file: unknown): Promise<void> };

async function fixture(close: () => Promise<void> = async () => {}) {
  const home = await mkdtemp(join(root!, 'cron-write-queue-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const stores = [new CronTaskStore(paths), new CronTaskStore(paths)];
  const sinks = [new RuntimeEntityStore(), new RuntimeEntityStore()];
  const overrides = new SessionConfigOverrides(), closes: string[] = [];
  const runtimes = stores.map((store, index) => {
    const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
      entityObservationSink: sinks[index], sessionOverrides: overrides, now: () => now, uuid: () => 'queue-task',
      skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No scheduled dispatch'); },
      async abortTurn() { assert.fail('No active run'); }, async closeSession(input) { closes.push(input.sessionKey); await close(); } });
    return runtime;
  });
  const { task } = await runtimes[0].createTask({ message: 'before', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  return { projectKey, paths, stores, sinks, overrides, closes, runtimes, task };
}

async function edits(refuse: boolean) {
  for (const original of refuse ? [new Error('original native write refusal'), undefined] : [undefined]) {
    const f = await fixture(), entered = deferred(), release = deferred();
    const writer = f.stores[0] as unknown as NativeWriter, write = writer.writeTaskFile.bind(writer);
    const other = f.stores[1] as unknown as NativeWriter, otherWrite = other.writeTaskFile.bind(other); let successorWrites = 0;
    const baseline = await readFile(f.paths.tasksFile, 'utf8');
    writer.writeTaskFile = async file => { entered.resolve(); await release.promise; if (refuse) throw original; await write(file); };
    other.writeTaskFile = async file => { successorWrites++; await otherWrite(file); };
    const input = { taskId: f.task.taskId, projectKey: f.projectKey, expectedRevision: 0, schedule: f.task.schedule };
    const first = f.runtimes[0].updateTask({ ...input, message: 'first' });
    const observed = first.then(value => ({ value }), error => ({ error }));
    let second: ReturnType<CronRuntime['updateTask']> | undefined;
    try {
      await entered.promise; second = f.runtimes[1].updateTask({ ...input, message: 'second' });
      let settled = false; void second.then(() => { settled = true; });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(settled, false); assert.equal(successorWrites, 0);
      assert.equal(await readFile(f.paths.tasksFile, 'utf8'), baseline);
      assert.equal(f.sinks[0].query({ projectId: f.projectKey, sessionId: f.task.sessionKey }).records.length, 1);
      assert.equal(f.sinks[1].query({ projectId: f.projectKey, sessionId: f.task.sessionKey }).records.length, 0);
      release.resolve(); const one = await observed, two = await second;
      if (refuse) {
        assert.ok('error' in one); assert.equal(one.error, original); assert.equal(two.updated, true);
      } else {
        assert.ok('value' in one); assert.equal(one.value.updated, true); assert.deepEqual(two, { updated: false, reason: 'conflict' });
      }
      const cold = await new CronTaskStore(f.paths).getTask(f.task.taskId);
      assert.equal(cold?.message, refuse ? 'second' : 'first'); assert.equal(cold?.revision, 1);
      assert.equal(cold?.sessionKey, f.task.sessionKey); assert.equal(cold?.createdAt, f.task.createdAt);
      const confirmed = f.sinks.flatMap(sink => sink.query({ projectId: f.projectKey, sessionId: f.task.sessionKey }).records)
        .filter(row => (row.data.entityChange as { action?: string }).action === 'updated');
      assert.equal(confirmed.length, 1);
      assert.deepEqual((confirmed[0].data.entityChange as { afterRevision: number }).afterRevision, 1);
      assert.deepEqual(f.closes, []); assert.ok(f.overrides.get(f.task.sessionKey));
    } finally {
      release.resolve(); await Promise.allSettled([observed, ...(second ? [second] : [])]);
      writer.writeTaskFile = write; other.writeTaskFile = otherWrite;
      await Promise.all(f.runtimes.map(runtime => runtime.stop()));
    }
  }
}

test('W5 1350 Cron two runtime edits serialize native writes and publish only the original revision winner', async () => { await edits(false); });
test('W5 1350 Cron native write Error or undefined refusal releases queued other-runtime edit without false observation', async () => { await edits(true); });

test('W5 1350 Cron refused native delete retains original session until committed retry drains held close', async () => {
  for (const original of [new Error('original native delete refusal'), undefined]) {
    const closeEntered = deferred(), closeRelease = deferred();
    const f = await fixture(async () => { closeEntered.resolve(); await closeRelease.promise; }), entered = deferred(), release = deferred();
    const writer = f.stores[0] as unknown as NativeWriter, write = writer.writeTaskFile.bind(writer);
    const baseline = await readFile(f.paths.tasksFile, 'utf8');
    writer.writeTaskFile = async () => { entered.resolve(); await release.promise; throw original; };
    const pending = f.runtimes[0].deleteTask({ taskId: f.task.taskId });
    const observed = pending.then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise; assert.equal(await readFile(f.paths.tasksFile, 'utf8'), baseline);
      assert.ok(f.overrides.get(f.task.sessionKey)); assert.deepEqual(f.closes, []);
      release.resolve(); const result = await observed; assert.ok('error' in result); assert.equal(result.error, original);
      assert.equal(await readFile(f.paths.tasksFile, 'utf8'), baseline);
      assert.ok(f.overrides.get(f.task.sessionKey)); assert.deepEqual(f.closes, []);
      writer.writeTaskFile = write;
      const retry = f.runtimes[0].deleteTask({ taskId: f.task.taskId });
      await closeEntered.promise;
      assert.deepEqual(await new CronTaskStore(f.paths).listTasks(), []);
      assert.equal(f.overrides.get(f.task.sessionKey), undefined); assert.deepEqual(f.closes, [f.task.sessionKey]);
      assert.deepEqual(await f.runtimes[1].deleteTask({ taskId: f.task.taskId }), { deleted: false, stoppedRunId: undefined });
      let stopped = false; const stopping = f.runtimes[0].stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      closeRelease.resolve();
      assert.deepEqual(await retry, { deleted: true, stoppedRunId: undefined }); await stopping;
      assert.deepEqual(f.closes, [f.task.sessionKey]);
    } finally { release.resolve(); closeRelease.resolve(); await observed; writer.writeTaskFile = write; await Promise.all(f.runtimes.map(runtime => runtime.stop())); }
  }
});

test('W5 1350 Cron queued public edit cannot resurrect another runtime native deletion', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const writer = f.stores[0] as unknown as NativeWriter, write = writer.writeTaskFile.bind(writer);
  writer.writeTaskFile = async file => { entered.resolve(); await release.promise; await write(file); };
  const deleting = f.runtimes[0].deleteTask({ taskId: f.task.taskId });
  let editing: ReturnType<CronRuntime['updateTask']> | undefined;
  try {
    await entered.promise;
    editing = f.runtimes[1].updateTask({ taskId: f.task.taskId, projectKey: f.projectKey,
      expectedRevision: 0, message: 'must not resurrect', schedule: f.task.schedule });
    let settled = false; void editing.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    assert.ok(await new CronTaskStore(f.paths).getTask(f.task.taskId));
    assert.deepEqual(f.closes, []); assert.ok(f.overrides.get(f.task.sessionKey));
    release.resolve(); assert.deepEqual(await deleting, { deleted: true, stoppedRunId: undefined });
    assert.deepEqual(await editing, { updated: false, reason: 'not_found' });
    assert.deepEqual(await new CronTaskStore(f.paths).listTasks(), []);
    assert.deepEqual(f.closes, [f.task.sessionKey]); assert.equal(f.overrides.get(f.task.sessionKey), undefined);
    assert.deepEqual(f.sinks[1].query({ projectId: f.projectKey, sessionId: f.task.sessionKey }).records, []);
  } finally {
    release.resolve(); await Promise.allSettled([deleting, ...(editing ? [editing] : [])]);
    writer.writeTaskFile = write; await Promise.all(f.runtimes.map(runtime => runtime.stop()));
  }
});
