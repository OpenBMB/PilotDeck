import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1470 native Cron manager history sorts per-project append tails and preserves cold query without effects', async () => {
  const home = await mkdtemp(join(root!, 'cron-manager-history-')), projects = [join(home, 'one'), join(home, 'two')];
  const paths = projects.map(projectKey => resolveCronPaths({ pilotHome: home, projectKey }));
  const minutes = [[9, 1], [8, 2]];
  for (const [index, projectKey] of projects.entries()) {
    const store = new CronTaskStore(paths[index]);
    for (const minute of minutes[index]) await store.appendRun({ schemaVersion: 1, runId: 'run-' + minute,
      taskId: 'original-task-' + index, sessionKey: 'original-session-' + index, projectKey,
      startedAt: '2026-10-23T00:0' + minute + ':00.000Z', outcome: 'completed' });
  }
  const before = await Promise.all(paths.map(async p => ({ bytes: await readFile(p.runHistoryFile, 'utf8'), mtime: (await stat(p.runHistoryFile)).mtimeMs })));
  let effects = 0;
  for (let cold = 0; cold < 2; cold++) {
    const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home });
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    try {
      for (const projectKey of projects) await manager.listTasks({ projectKey });
      const one = await manager.listTasks({ includeHistory: true, limit: 1 });
      assert.deepEqual(one.recentRuns?.map(r => r.runId), ['run-2']);
      const two = await manager.listTasks({ includeHistory: true, limit: 2 });
      assert.deepEqual(two.recentRuns?.map(r => r.runId), ['run-9', 'run-8']);
      const scoped = await manager.listTasks({ projectKey: projects[0], includeHistory: true, limit: 1 });
      assert.deepEqual(scoped.recentRuns?.map(r => r.runId), ['run-1']);
      assert.deepEqual((await manager.listTasks({ includeHistory: true, limit: 0 })).recentRuns, []);
      assert.equal((await manager.listTasks({ includeHistory: false })).recentRuns, undefined);
    } finally { await manager.stop(); }
  }
  assert.equal(effects, 0);
  assert.deepEqual(await Promise.all(paths.map(async p => ({ bytes: await readFile(p.runHistoryFile, 'utf8'), mtime: (await stat(p.runHistoryFile)).mtimeMs }))), before);
});
