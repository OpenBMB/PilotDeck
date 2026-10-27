import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import type { CronListResult } from '../../src/cron/protocol/types.js';

for (const mode of ['runtime', 'manager', 'tool', 'global'] as const) {
  test(`W5 native Cron ${mode} query preserves exact task and history read refusal without partial success or replay`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    for (const phase of ['tasks', 'history'] as const) for (const failure of [new Error('original-query-refusal'), undefined]) {
      const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-query-refusal-'));
      const projects: string[] = [join(home, 'one'), join(home, 'two')];
      const native = createNativeCronProjectStorageProvider();
      const stores: Array<ReturnType<typeof native.create>> = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
      for (const [index, storage] of stores.entries()) await storage.taskStore.appendRun({ schemaVersion: 1,
        runId: 'run-' + index, taskId: 'task-' + index, sessionKey: 'session-' + index, projectKey: projects[index],
        startedAt: `2026-10-24T00:0${index}:00Z`, outcome: 'completed' });
      const snapshot = () => Promise.all(stores.map(async storage => ({
        bytes: await readFile(storage.paths.runHistoryFile, 'utf8'), mtime: (await stat(storage.paths.runHistoryFile)).mtimeMs,
      })));
      const before = await snapshot();
      const provider = { ...native, create(input: { pilotHome: string; projectKey: string }) {
        const index = projects.indexOf(input.projectKey); assert.ok(index >= 0); return stores[index];
      } };
      const options = { config: defaultCronConfig(), pilotHome: home, projectKey: projects[0], cronStorageProvider: provider };
      const owner = mode === 'runtime' ? new CronRuntime(options) : createCronManager(options);
      let effects = 0;
      owner.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
      if (mode !== 'runtime') for (const projectKey of mode === 'global' ? projects : [projects[0]]) await owner.listTasks({ projectKey });
      const reads: string[] = [];
      const originals = stores.map(storage => ({ tasks: storage.taskStore.listTasks.bind(storage.taskStore),
        history: storage.taskStore.listRuns.bind(storage.taskStore) }));
      stores.forEach((storage, index) => {
        storage.taskStore.listTasks = async () => {
          reads.push('tasks-' + index); if (index === 0 && phase === 'tasks') throw failure;
          return originals[index].tasks();
        };
        storage.taskStore.listRuns = async limit => {
          reads.push('history-' + index); if (index === 0 && phase === 'history') throw failure;
          return originals[index].history(limit);
        };
      });
      const restore = () => stores.forEach((storage, index) => {
        storage.taskStore.listTasks = originals[index].tasks; storage.taskStore.listRuns = originals[index].history;
      });
      const invoke = (): Promise<CronListResult> => mode === 'tool'
        ? owner.getTools().find(tool => tool.name === 'cron_list')!.execute({ includeHistory: true, limit: 1 }, { cwd: projects[0] } as never)
          .then(result => result.data as CronListResult)
        : owner.listTasks({ includeHistory: true, limit: 1, ...(mode === 'global' ? {} : { projectKey: projects[0] }) });
      try {
        let rejected = false, caught: unknown;
        try { await invoke(); } catch (error) { rejected = true; caught = error; }
        assert.equal(rejected, true); assert.equal(caught, failure);
        assert.deepEqual(reads, phase === 'tasks' ? ['tasks-0'] : ['tasks-0', 'history-0']);
        assert.deepEqual(await snapshot(), before); assert.equal(effects, 0);
        restore();
        const retry = await invoke();
        assert.deepEqual(retry.tasks, []);
        assert.deepEqual(retry.recentRuns?.map(run => run.runId), [mode === 'global' ? 'run-1' : 'run-0']);
        assert.deepEqual(await snapshot(), before); assert.equal(effects, 0);
        t.diagnostic(JSON.stringify({ mode, phase, reason: failure instanceof Error ? 'Error' : 'undefined',
          refusedReads: reads, explicitRetry: retry.recentRuns?.map(run => run.runId), effects }));
      } finally { restore(); await owner.stop(); }
      assert.equal(effects, 0); assert.deepEqual(await snapshot(), before);
    }
  });
}
