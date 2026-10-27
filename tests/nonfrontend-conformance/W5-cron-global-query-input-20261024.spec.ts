import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';

for (const scenario of ['selection', 'limit'] as const) {
  test(`W5 native Cron global query retains admitted ${scenario} across two project reads`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-global-query-'));
    const projects = [join(home, 'one'), join(home, 'two')];
    const native = createNativeCronProjectStorageProvider();
    const stores = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
    const provider = { ...native, create(input: { pilotHome: string; projectKey: string }) {
      const index = projects.indexOf(input.projectKey); assert.ok(index >= 0); return stores[index];
    } };
    for (const [index, storage] of stores.entries()) {
      for (const minute of [[9, 1], [8, 2]][index]) await storage.taskStore.appendRun({ schemaVersion: 1,
        runId: 'run-' + minute, taskId: 'task-' + index, sessionKey: 'session-' + index,
        projectKey: projects[index], startedAt: `2026-10-24T00:0${minute}:00Z`, outcome: 'completed' });
    }
    const snapshot = () => Promise.all(stores.map(async storage => ({
      bytes: await readFile(storage.paths.runHistoryFile, 'utf8'),
      mtime: (await stat(storage.paths.runHistoryFile)).mtimeMs,
    })));
    const before = await snapshot();
    let effects = 0;
    const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, cronStorageProvider: provider });
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    for (const projectKey of projects) await manager.listTasks({ projectKey });
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const held = new Promise<void>(resolve => { release = resolve; });
    const originalList = stores[0].taskStore.listTasks.bind(stores[0].taskStore);
    stores[0].taskStore.listTasks = async () => { const tasks = await originalList(); enter(); await held; return tasks; };
    const limits: Array<{ project: number; limit: number | undefined }> = [];
    const originalRuns = stores.map(storage => storage.taskStore.listRuns.bind(storage.taskStore));
    stores.forEach((storage, project) => { storage.taskStore.listRuns = async limit => {
      limits.push({ project, limit }); return originalRuns[project](limit);
    }; });
    const input = { includeHistory: true, limit: 1, projectKey: undefined as string | undefined };
    const pending = manager.listTasks(input);
    try {
      await entered;
      input.limit = 0; input.projectKey = projects[1];
      if (scenario === 'selection') input.includeHistory = false;
      release();
      const result = await pending;
      assert.deepEqual(result.tasks, []);
      assert.deepEqual(result.recentRuns?.map(run => run.runId), ['run-9']);
      assert.deepEqual(limits, [{ project: 0, limit: Infinity }, { project: 1, limit: Infinity }]);
      assert.deepEqual(await snapshot(), before); assert.equal(effects, 0);
      t.diagnostic(JSON.stringify({ scenario, projectsRead: limits.map(item => item.project),
        allProjectLimitsInfinite: limits.every(item => item.limit === Infinity), result: result.recentRuns?.map(run => run.runId), effects }));
    } finally {
      release(); await pending;
      stores[0].taskStore.listTasks = originalList;
      stores.forEach((storage, index) => { storage.taskStore.listRuns = originalRuns[index]; });
      await manager.stop();
    }
    assert.equal(effects, 0); assert.deepEqual(await snapshot(), before);
  });
}
