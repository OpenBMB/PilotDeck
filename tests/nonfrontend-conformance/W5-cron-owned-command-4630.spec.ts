import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import '../nonfrontend-conformance/W5-cron-runnow-input-4510.spec.js';
import '../nonfrontend-conformance/W5-cron-manager-input-4540.spec.js';
import '../nonfrontend-conformance/W5-cron-delete-input-4570.spec.js';
import '../nonfrontend-conformance/W5-cron-delete-active-input-4580.spec.js';
import '../nonfrontend-conformance/W5-cron-active-control-1200.spec.js';
import '../nonfrontend-conformance/W5-cron-write-queue-1350.spec.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
test('W5 4630 Manager deletion retains original project task and stop flag across runtime resolution', async () => {
  const home = await mkdtemp(join(root!, 'manager-delete-owned-')), projectKey = join(home, 'project');
  const provider = createNativeCronProjectStorageProvider(), storage = provider.create({ pilotHome: home, projectKey });
  let ids = 0, effects = 0; const closes: string[] = [];
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, now: () => new Date('2026-10-24T00:00:00Z'),
    uuid: () => 'task-' + ++ids, cronStorageProvider: { ...provider, create: () => storage }, logger: { info() {}, warn() {} } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('No dispatch'); }, async abortTurn() { effects++; }, async closeSession(input) { closes.push(input.sessionKey); } });
  await manager.createTask({ projectKey, message: 'Original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
  await manager.createTask({ projectKey, message: 'Other', schedule: { type: 'once', runAt: '2099-01-02T00:00:00Z' } });
  const list = storage.taskStore.listTasks.bind(storage.taskStore), entered = deferred(), release = deferred(); let reads = 0;
  storage.taskStore.listTasks = async () => { const tasks = await list(); if (++reads === 1) { entered.resolve(); await release.promise; } return tasks; };
  const input = { projectKey, taskId: 'task-1', stopRunning: false }, pending = manager.deleteTask(input);
  try {
    await entered.promise; input.taskId = 'task-2'; input.projectKey = join(home, 'foreign'); input.stopRunning = true;
    release.resolve(); assert.deepEqual(await pending, { deleted: true, stoppedRunId: undefined });
    assert.deepEqual((await list()).map(t => [t.taskId, t.projectKey]), [['task-2', projectKey]]);
    assert.deepEqual(closes, ['cron:task-1']); assert.equal(effects, 0);
  } finally { release.resolve(); await pending; await manager.stop(); }
});

test('W5 4630 runtime and Manager snapshot getter refusal preserves identity with no store or stopped input read', async () => {
  for (const kind of ['runtime', 'manager'] as const) {
    const home = await mkdtemp(join(root!, 'command-getter-')), projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
    const provider = createNativeCronProjectStorageProvider(); let reads = 0, deletes = 0, effects = 0;
    const list = store.listTasks.bind(store), remove = store.deleteTask.bind(store);
    store.listTasks = async () => { reads++; return list(); }; store.deleteTask = async id => { deletes++; return remove(id); };
    const options = { config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => new Date('2026-10-24T00:00:00Z'),
      uuid: () => 'task', skipToolCreation: true, cronStorageProvider: { ...provider, create: () => ({ paths, taskStore: store }) }, logger: { info() {}, warn() {} } };
    const owner = kind === 'runtime' ? new CronRuntime(options) : createCronManager(options);
    owner.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() {} });
    await owner.createTask({ projectKey, message: 'Original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    const bytes = await readFile(paths.tasksFile), mtime = (await stat(paths.tasksFile)).mtimeMs, baselineReads = reads;
    let getterReads = 0; const refusal = new Error('original command getter refusal');
    const input = { projectKey, taskId: 'task' };
    Object.defineProperty(input, 'taskId', { get() { getterReads++; throw refusal; } });
    try {
      for (const action of [() => owner.runTaskNow(input), () => owner.deleteTask(input)]) {
        let pending!: Promise<unknown>; assert.doesNotThrow(() => { pending = action(); });
        await assert.rejects(pending, error => error === refusal);
      }
      assert.equal(getterReads, 2); assert.equal(reads, baselineReads); assert.equal(deletes, 0); assert.equal(effects, 0);
      assert.ok((await readFile(paths.tasksFile)).equals(bytes)); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
      await owner.stop();
      await assert.rejects(owner.runTaskNow(input), /draining/); await assert.rejects(owner.deleteTask(input), /draining/);
      assert.equal(getterReads, 2);
    } finally { await owner.stop(); }
  }
});
