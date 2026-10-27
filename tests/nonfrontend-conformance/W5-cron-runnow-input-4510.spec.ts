import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
test('W5 4510 admitted native Cron run-now retains original task selection across held store read', async () => {
  const home = await mkdtemp(join(root!, 'cron-runnow-input-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
  let ids = 0, effects = 0;
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => new Date('2026-10-24T00:00:00Z'), uuid: () => 'task-' + ++ids, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('No dispatch'); }, async abortTurn() { effects++; }, async closeSession() {} });
  await runtime.createTask({ message: 'Original selected message', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
  await runtime.createTask({ message: 'Other task message', schedule: { type: 'once', runAt: '2099-01-02T00:00:00Z' } });
  const before = await readFile(paths.tasksFile), mtime = (await stat(paths.tasksFile)).mtimeMs;
  const nativeList = store.listTasks.bind(store), entered = deferred(), release = deferred(); let reads = 0;
  store.listTasks = async () => { const tasks = await nativeList(); if (++reads === 1) { entered.resolve(); await release.promise; } return tasks; };
  const input = { taskId: 'task-1' }, pending = runtime.runTaskNow(input);
  let child: Awaited<ReturnType<typeof nativeList>>[number] | undefined;
  try {
    await entered.promise; assert.ok((await readFile(paths.tasksFile)).equals(before)); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
    input.taskId = 'task-2'; release.resolve();
    const result = await pending; assert.equal(result.started, true);
    if (!result.started) assert.fail('Original admitted task must start');
    child = (await nativeList()).find(task => task.taskId === result.taskId);
    assert.equal(ids, 3); assert.equal(effects, 0);
    assert.deepEqual((await nativeList()).filter(task => task.taskId !== result.taskId).map(task => [task.taskId, task.message]),
      [['task-1', 'Original selected message'], ['task-2', 'Other task message']]);
    assert.deepEqual((await new CronTaskStore(paths).listTasks()).find(task => task.taskId === result.taskId), child);
    console.log(JSON.stringify({ admittedTask: 'task-1', callerReplacement: input.taskId, childTask: child?.taskId, childMessage: child?.message, effects, originalTasksRetained: true }));
  } finally { release.resolve(); await pending; await runtime.stop(); }
  assert.equal(child?.message, 'Original selected message', 'One admitted run-now must keep original selection after asynchronous store read');
});
