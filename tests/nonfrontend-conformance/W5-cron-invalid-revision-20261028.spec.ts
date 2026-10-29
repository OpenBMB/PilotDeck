import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const schedule = { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' };
const variants = [
  ['negative', -1], ['fractional', 0.5], ['string', '1'], ['null', null],
  ['unsafe', Number.MAX_SAFE_INTEGER + 1],
] as const;

for (const [label, revision] of variants) {
  test(`W5 Cron explicit ${label} revision refuses stale zero update without rewriting native facts`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-invalid-revision-'));
    const projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey });
    const store = new CronTaskStore(paths);
    const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
      uuid: () => 'original', store, skipToolCreation: true });
    try {
      await runtime.createTask({ message: 'original', schedule });
      const file = JSON.parse(await readFile(paths.tasksFile, 'utf8'));
      file.tasks[0].revision = revision;
      await writeFile(paths.tasksFile, JSON.stringify(file, null, 2));
      const before = await readFile(paths.tasksFile);
      await assert.rejects(runtime.updateTask({ projectKey, taskId: 'original', expectedRevision: 0,
        message: 'stale-zero', schedule }), /Invalid cron task record/);
      assert.ok((await readFile(paths.tasksFile)).equals(before));
      await assert.rejects(store.listTasks(), /Invalid cron task record/);
      await assert.rejects(store.deleteTask('original'), /Invalid cron task record/);
      assert.ok((await readFile(paths.tasksFile)).equals(before));
      file.tasks[0].revision = 1;
      await writeFile(paths.tasksFile, JSON.stringify(file, null, 2));
      assert.deepEqual(await runtime.updateTask({ projectKey, taskId: 'original', expectedRevision: 0,
        message: 'stale-zero', schedule }), { updated: false, reason: 'conflict' });
      const result = await runtime.updateTask({ projectKey, taskId: 'original', expectedRevision: 1,
        message: 'explicit-successor', schedule });
      assert.equal(result.updated, true);
      assert.equal((await store.getTask('original'))?.revision, 2);
      assert.equal((await store.getTask('original'))?.message, 'explicit-successor');
    } finally { await runtime.stop(); }
  });
}

test('W5 Cron legacy absent revision retains explicit zero compatibility', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-legacy-revision-'));
  const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  await mkdir(paths.projectDir, { recursive: true });
  const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
    uuid: () => 'legacy', skipToolCreation: true });
  try {
    await runtime.createTask({ message: 'legacy', schedule });
    const file = JSON.parse(await readFile(paths.tasksFile, 'utf8'));
    delete file.tasks[0].revision;
    await writeFile(paths.tasksFile, JSON.stringify(file));
    const store = new CronTaskStore(paths);
    assert.equal((await store.getTask('legacy'))?.revision, 0);
    const result = await runtime.updateTask({ projectKey, taskId: 'legacy', expectedRevision: 0,
      message: 'legacy-successor', schedule });
    assert.equal(result.updated, true);
    assert.equal((await store.getTask('legacy'))?.revision, 1);
  } finally { await runtime.stop(); }
});
