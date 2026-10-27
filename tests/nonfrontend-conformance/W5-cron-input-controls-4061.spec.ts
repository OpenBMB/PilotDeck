import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import type { CronUpdateInput } from '../../src/cron/protocol/types.js';
import '../cron/cron-editing.spec.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function fixture() {
  const home = await mkdtemp(join(root!, 'controls-')), projectKey = join(home, 'project');
  const native = createNativeCronProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey });
  let updates = 0, effects = 0;
  const update = storage.taskStore.updateTask.bind(storage.taskStore);
  storage.taskStore.updateTask = async (...args) => { updates++; return update(...args); };
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey,
    cronStorageProvider: { ...native, create: () => storage }, now: () => now, uuid: () => 'task', skipToolCreation: true,
    logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('No dispatch'); }, async abortTurn() { effects++; }, async closeSession() {} });
  await runtime.createTask({ message: 'seed', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  const command = (): CronUpdateInput => ({ taskId: 'task', projectKey, expectedRevision: 0,
    message: 'admitted', timezone: 'UTC', schedule: { type: 'once', runAt: '2026-10-25T00:00:00Z' } });
  const snapshot = async () => ({ bytes: await readFile(storage.paths.tasksFile), mtime: (await stat(storage.paths.tasksFile)).mtimeMs });
  return { runtime, storage, projectKey, command, snapshot, counts: () => ({ updates, effects }) };
}

test('W5 4061 admission detaches all update fields and nested schedule before deferred validation', async () => {
  const f = await fixture();
  try {
    const input = f.command(), schedule = input.schedule;
    const pending = f.runtime.updateTask(input);
    input.taskId = 'other'; input.projectKey = '/late-project'; input.expectedRevision = 42;
    input.message = 'late'; input.timezone = 'Invalid/Late';
    if (schedule.type === 'once') schedule.runAt = '2026-10-26T00:00:00Z';
    const result = await pending; assert.equal(result.updated, true);
    if (!result.updated) assert.fail('Admitted original must commit');
    assert.equal(result.task.message, 'admitted'); assert.equal(result.task.timezone, 'UTC');
    assert.equal(result.task.revision, 1); assert.equal(result.task.projectKey, f.projectKey);
    assert.deepEqual(result.task.schedule, { type: 'once', runAt: '2026-10-25T00:00:00Z' });
    assert.deepEqual((await f.storage.taskStore.listTasks()).find(task => task.taskId === 'task'), result.task);
    assert.deepEqual(f.counts(), { updates: 1, effects: 0 });
  } finally { await f.runtime.stop(); }
});

test('W5 4061 held stale revision cannot be replaced by caller to bypass native CAS', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const update = f.storage.taskStore.updateTask.bind(f.storage.taskStore);
  f.storage.taskStore.updateTask = async (...args) => { entered.resolve(); await release.promise; return update(...args); };
  const input = { ...f.command(), expectedRevision: 9 }, pending = f.runtime.updateTask(input);
  try {
    await entered.promise; const before = await f.snapshot();
    input.expectedRevision = 0; input.projectKey = '/late-project'; input.message = 'late';
    release.resolve(); assert.deepEqual(await pending, { updated: false, reason: 'conflict' });
    const task = (await f.storage.taskStore.listTasks()).find(task => task.taskId === 'task'); assert.equal(task?.message, 'seed'); assert.equal(task?.revision, 0);
    assert.deepEqual((await f.snapshot()).bytes, before.bytes);
    assert.deepEqual(f.counts(), { updates: 1, effects: 0 });
  } finally { release.resolve(); await pending; await f.runtime.stop(); }
});

test('W5 4061 getter and clone failures retain exact rejection before store and stopped input is unread', async t => {
  const f = await fixture(), refusal = new Error('exact getter refusal'); let reads = 0;
  try {
    const before = await f.snapshot(), input = f.command();
    Object.defineProperty(input, 'message', { enumerable: true, get() { reads++; throw refusal; } });
    let pending!: ReturnType<typeof f.runtime.updateTask>;
    assert.doesNotThrow(() => { pending = f.runtime.updateTask(input); });
    await assert.rejects(pending, error => error === refusal); assert.equal(reads, 1);
    const originalClone = structuredClone; let cloneFailure: unknown;
    const spy = t.mock.method(globalThis, 'structuredClone', function(value: unknown, options?: StructuredSerializeOptions) {
      try { return originalClone(value, options); } catch (error) { cloneFailure = error; throw error; }
    });
    const uncloneable = Object.assign(f.command(), { extra: () => undefined });
    await assert.rejects(f.runtime.updateTask(uncloneable), error => error === cloneFailure && error instanceof DOMException && error.name === 'DataCloneError');
    spy.mock.restore();
    assert.deepEqual(await f.snapshot(), before); assert.deepEqual(f.counts(), { updates: 0, effects: 0 });
    await f.runtime.stop();
    await assert.rejects(f.runtime.updateTask(input), /draining or stopped/); assert.equal(reads, 1);
  } finally { await f.runtime.stop(); }
});
