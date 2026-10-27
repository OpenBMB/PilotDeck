import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 3340 native Cron manager bounded history preserves newest started run across completion order', async t => {
  const home = await mkdtemp(join(root!, 'cron-completion-order-')), projects = [join(home, 'one'), join(home, 'two')];
  const paths = projects.map(projectKey => resolveCronPaths({ pilotHome: home, projectKey }));
  const stores = paths.map(p => new CronTaskStore(p));
  const run = (projectKey: string, runId: string, minute: string) => ({ schemaVersion: 1 as const, projectKey,
    runId, taskId: 'task-' + runId, sessionKey: 'session-' + runId,
    startedAt: `2026-10-23T00:${minute}:00.000Z`, finishedAt: '2026-10-23T01:00:00.000Z', outcome: 'completed' as const });
  const newest = run(projects[0], 'newer-started-finished-first', '30');
  const oldest = run(projects[0], 'older-started-finished-last', '10');
  const middle = run(projects[1], 'middle-started', '20');
  await stores[0].appendRun(newest); await stores[0].appendRun(oldest); await stores[1].appendRun(middle);
  const manager = createCronManager({ pilotHome: home, config: defaultCronConfig(), logger: { info() {}, warn() {} } });
  let effects = 0;
  manager.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('Read must not dispatch'); },
    async abortTurn() { effects++; assert.fail('Read must not abort'); }, async closeSession() { effects++; } });
  try {
    for (const projectKey of projects) await manager.listTasks({ projectKey });
    const snapshot = async (file: string) => ({ bytes: await readFile(file, 'utf8'), mtime: (await stat(file)).mtimeMs });
    const before = await Promise.all(paths.map(p => snapshot(p.runHistoryFile)));
    const all = await manager.listTasks({ includeHistory: true, limit: 3 });
    assert.deepEqual(all.recentRuns?.map(r => r.runId), [newest.runId, middle.runId, oldest.runId]);
    const limited = await manager.listTasks({ includeHistory: true, limit: 1 });
    assert.equal(effects, 0); assert.deepEqual(await Promise.all(paths.map(p => snapshot(p.runHistoryFile))), before);
    t.diagnostic(JSON.stringify({ appendOrderProjectOne: [newest.runId, oldest.runId], fullSorted: all.recentRuns?.map(r => r.runId),
      bounded: limited.recentRuns?.map(r => r.runId), expected: newest.runId, effects }));
    assert.deepEqual(limited.recentRuns?.map(r => r.runId), [newest.runId], 'Global limit must preserve the first result of the same startedAt ordering');
  } finally { await manager.stop(); }
});
