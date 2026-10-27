import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

for (const [label, original] of [
  ['future schema', JSON.stringify({ schemaVersion: 999, tasks: [{ opaqueFutureRecord: true }] })],
  ['malformed JSON', '{"schemaVersion":1,"tasks":['],
] as const) {
  test(`W5-CR-01: ${label} is preserved and mutation refuses`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w5-cron-version-'));
    const paths = resolveCronPaths({ pilotHome: root, projectKey: join(root, 'project') });
    try {
      await mkdir(paths.projectDir, { recursive: true });
      await writeFile(paths.tasksFile, original);
      const store = new CronTaskStore(paths);
      const [outcome] = await Promise.allSettled([store.updateTask('absent', task => task)]);
      assert.equal(await readFile(paths.tasksFile, 'utf8'), original);
      assert.equal(outcome.status, 'rejected');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}

test('W5-CR-01: valid no-match update preserves a valid task store', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-cron-valid-'));
  const paths = resolveCronPaths({ pilotHome: root, projectKey: join(root, 'project') });
  const valid = JSON.stringify({ schemaVersion: 1, tasks: [] });
  try {
    await mkdir(paths.projectDir, { recursive: true });
    await writeFile(paths.tasksFile, valid);
    const store = new CronTaskStore(paths);
    const result = await store.updateTask('absent', task => task);
    assert.equal(result, undefined);
    assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')), JSON.parse(valid));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
