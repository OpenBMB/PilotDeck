import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import type { CronTask } from '../../src/cron/protocol/types.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

async function setup() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-tracked-js-'));
  const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const store = new CronTaskStore(paths);
  const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
    uuid: () => 'original', store, skipToolCreation: true });
  await runtime.createTask({ message: 'original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
  await runtime.stop();
  const task = await store.getTask('original');
  assert.ok(task);
  return { paths, store, task };
}

for (const operation of ['put', 'replace', 'update'] as const) {
  test(`W5 tracked Cron Store ${operation} refuses malformed outgoing revision without changing native bytes`, async () => {
    const { paths, store, task } = await setup();
    const before = await readFile(paths.tasksFile);
    const invalid = { ...task, revision: -1 };
    const mutation = operation === 'put' ? store.putTask(invalid)
      : operation === 'replace' ? store.replaceTask(invalid)
      : store.updateTask(task.taskId, () => invalid);
    await assert.rejects(mutation, /Invalid cron task record/);
    assert.ok((await readFile(paths.tasksFile)).equals(before));
    assert.deepEqual(await store.getTask(task.taskId), task);
    const successor = { ...task, message: 'valid-successor', revision: 1 };
    await store.replaceTask(successor);
    assert.deepEqual(await new CronTaskStore(paths).getTask(task.taskId), successor);
  });
}

test('W5 tracked Cron Store refuses unknown native schedule type without repairing stored facts', async () => {
  const { paths, store, task } = await setup();
  const invalid = { ...task, schedule: { type: 'unsupported', runAt: '2099-01-01T00:00:00Z' } };
  await writeFile(paths.tasksFile, JSON.stringify({ schemaVersion: 1, tasks: [invalid] }));
  const before = await readFile(paths.tasksFile);
  await assert.rejects(store.listTasks(), /Invalid cron task record/);
  await assert.rejects(store.deleteTask(task.taskId), /Invalid cron task record/);
  assert.ok((await readFile(paths.tasksFile)).equals(before));
  await writeFile(paths.tasksFile, JSON.stringify({ schemaVersion: 1, tasks: [task] }));
  assert.deepEqual(await new CronTaskStore(paths).getTask(task.taskId), task as CronTask);
});
