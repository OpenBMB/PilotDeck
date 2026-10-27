import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import type { CronUpdateInput } from '../../src/cron/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 4010 admitted native Cron update retains original command fields while store ownership waits', async t => {
  const home = await mkdtemp(join(root!, 'cron-update-input-')), projectKey = join(home, 'project');
  const native = createNativeCronProjectStorageProvider();
  const storage = native.create({ pilotHome: home, projectKey });
  const entered = deferred(), release = deferred();
  let updates = 0, effects = 0;
  const update = storage.taskStore.updateTask.bind(storage.taskStore);
  storage.taskStore.updateTask = async (...args) => { updates++; entered.resolve(); await release.promise; return update(...args); };
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey,
    cronStorageProvider: { ...native, create: () => storage }, now: () => now, uuid: () => 'original-task',
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('Future task cannot dispatch'); },
    async abortTurn() { effects++; assert.fail('No running task'); }, async closeSession() {} });
  let pending: ReturnType<typeof runtime.updateTask> | undefined;
  try {
    const { task } = await runtime.createTask({ message: 'seed', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
    const input: CronUpdateInput = { taskId: task.taskId, projectKey, expectedRevision: 0,
      message: 'original admitted message', schedule: { type: 'once', runAt: '2026-10-25T00:00:00Z' } };
    pending = runtime.updateTask(input);
    await entered.promise;
    const before = { bytes: await readFile(storage.paths.tasksFile), mtime: (await stat(storage.paths.tasksFile)).mtimeMs };
    assert.equal((await new CronTaskStore(storage.paths).getTask(task.taskId))?.message, 'seed');
    input.message = 'late caller replacement';
    input.schedule = { type: 'once', runAt: '2026-10-26T00:00:00Z' };
    assert.ok((await readFile(storage.paths.tasksFile)).equals(before.bytes));
    assert.equal((await stat(storage.paths.tasksFile)).mtimeMs, before.mtime);
    release.resolve();
    const result = await pending; assert.equal(result.updated, true);
    if (!result.updated) assert.fail('Original revision must update');
    await runtime.stop();
    const cold = await new CronTaskStore(storage.paths).getTask(task.taskId);
    assert.equal(updates, 1); assert.equal(effects, 0); assert.equal(cold?.revision, 1);
    assert.deepEqual(cold?.schedule, { type: 'once', runAt: '2026-10-25T00:00:00Z' });
    assert.deepEqual(cold, result.task);
    t.diagnostic(JSON.stringify({ original: 'original admitted message', actual: cold?.message,
      schedule: cold?.schedule, revision: cold?.revision, updates, effects }));
    assert.equal(cold?.message, 'original admitted message', 'One admitted command must not mix original schedule with late caller message');
  } finally { release.resolve(); await pending; await runtime.stop(); }
});
