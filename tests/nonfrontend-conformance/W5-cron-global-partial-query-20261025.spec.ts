import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';

for (const phase of ['tasks', 'history'] as const) {
  test(`W5 global Cron query discards prior project results after second-project ${phase} refusal`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    for (const failure of [new Error('second-project-read-refusal'), undefined]) {
      const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'partial-query-'));
      const projects: string[] = ['one', 'two', 'three'].map(name => join(home, name));
      const native = createNativeCronProjectStorageProvider();
      const stores: Array<ReturnType<typeof native.create>> = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
      let effects = 0;
      const manager = createCronManager({ pilotHome: home, config: defaultCronConfig(),
        cronStorageProvider: { ...native, create: input => stores[projects.indexOf(input.projectKey)] } });
      manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
      for (let index = 0; index < 3; index++) {
        await stores[index].taskStore.appendRun({ schemaVersion: 1, runId: 'run-' + index, taskId: 'task-' + index,
          sessionKey: 'session-' + index, projectKey: projects[index], startedAt: `2026-10-24T00:0${index}:00Z`, outcome: 'completed' });
        await manager.listTasks({ projectKey: projects[index] });
      }
      const snapshot = () => Promise.all(stores.map(async storage => ({ bytes: await readFile(storage.paths.runHistoryFile, 'utf8'),
        mtime: (await stat(storage.paths.runHistoryFile)).mtimeMs })));
      const before = await snapshot(), reads: string[] = [];
      const originals = stores.map(storage => ({ tasks: storage.taskStore.listTasks.bind(storage.taskStore),
        history: storage.taskStore.listRuns.bind(storage.taskStore) }));
      stores.forEach((storage, index) => {
        storage.taskStore.listTasks = async () => {
          reads.push('tasks-' + index);
          if (index === 1 && phase === 'tasks') throw failure;
          return originals[index].tasks();
        };
        storage.taskStore.listRuns = async limit => {
          reads.push('history-' + index);
          if (index === 1 && phase === 'history') throw failure;
          return originals[index].history(limit);
        };
      });
      const restore = () => stores.forEach((storage, index) => {
        storage.taskStore.listTasks = originals[index].tasks; storage.taskStore.listRuns = originals[index].history;
      });
      try {
        let rejected = false, caught: unknown;
        try { await manager.listTasks({ includeHistory: true, limit: 1 }); }
        catch (error) { rejected = true; caught = error; }
        assert.equal(rejected, true); assert.equal(caught, failure);
        assert.deepEqual(reads, ['tasks-0', 'history-0', 'tasks-1', ...(phase === 'history' ? ['history-1'] : [])]);
        assert.deepEqual(await snapshot(), before); assert.equal(effects, 0);
        restore();
        const retry = await manager.listTasks({ includeHistory: true, limit: 1 });
        assert.deepEqual(retry.tasks, []);
        assert.deepEqual(retry.recentRuns?.map(run => run.runId), ['run-2']);
        assert.deepEqual(await snapshot(), before); assert.equal(effects, 0);
      } finally { restore(); await manager.stop(); }
      assert.equal(effects, 0); assert.deepEqual(await snapshot(), before);
    }
  });
}
