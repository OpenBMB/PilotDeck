import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import type { CronListResult } from '../../src/cron/protocol/types.js';

function barrier() {
  let release!: () => void;
  return { promise: new Promise<void>(resolve => { release = resolve; }), release: () => release() };
}

for (const scenario of ['selection', 'limit'] as const) {
for (const mode of ['runtime', 'manager', 'tool'] as const) {
  const title = scenario === 'selection' ? 'history selection and limit' : 'history limit';
  test(`W5 Cron ${mode} list retains admitted ${title} during native task read`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-list-input-'));
    const projectKey = join(home, 'project'), native = createNativeCronProjectStorageProvider();
    const storage = native.create({ pilotHome: home, projectKey });
    const provider = { ...native, create: () => storage };
    const options = { config: defaultCronConfig(), pilotHome: home, projectKey,
      cronStorageProvider: provider, logger: { info() {}, warn() {} },
      now: () => new Date('2026-10-24T00:00:00Z'), uuid: () => 'task-1' };
    let turns = 0, closes = 0;
    const seed = createCronManager(options);
    seed.bindAgentGateway({ async *submitTurn() { turns++; }, async abortTurn() { turns++; },
      async closeSession() { closes++; } });
    const task = (await seed.createTask({ projectKey, message: 'Original task',
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } })).task;
    for (const runId of ['run-1', 'run-2']) await storage.taskStore.appendRun({ schemaVersion: 1,
      taskId: task.taskId, sessionKey: task.sessionKey, projectKey, runId,
      startedAt: runId === 'run-1' ? '2026-10-23T01:00:00Z' : '2026-10-23T02:00:00Z', outcome: 'completed' });
    await seed.stop(); assert.equal(closes, 1);
    const originalTasks = await storage.taskStore.listTasks();
    const owner = mode === 'runtime' ? new CronRuntime(options) : createCronManager(options);
    const before = await Promise.all([readFile(storage.paths.tasksFile), readFile(storage.paths.runHistoryFile)]);
    const originalList = storage.taskStore.listTasks.bind(storage.taskStore), entered = barrier(), release = barrier();
    let reads = 0;
    storage.taskStore.listTasks = async () => {
      const tasks = await originalList();
      if (++reads === 1) { entered.release(); await release.promise; }
      return tasks;
    };
    const input = { projectKey, includeHistory: true, limit: 1 };
    const pending = mode === 'tool'
      ? owner.getTools().find(tool => tool.name === 'cron_list')!.execute(input, { cwd: projectKey } as never)
        .then(result => result.data as CronListResult)
      : owner.listTasks(input);
    let result: CronListResult | undefined;
    try {
      await entered.promise;
      if (scenario === 'selection') input.includeHistory = false;
      input.limit = 0;
      release.release(); result = await pending;
      assert.deepEqual(result.tasks, originalTasks);
      const after = await Promise.all([readFile(storage.paths.tasksFile), readFile(storage.paths.runHistoryFile)]);
      assert.ok(after.every((bytes, index) => bytes.equals(before[index])));
      assert.equal(turns, 0); assert.equal(closes, 1);
      t.diagnostic(JSON.stringify({ mode, scenario, admitted: { includeHistory: true, limit: 1 },
        hasHistory: result.recentRuns !== undefined, runIds: result.recentRuns?.map(run => run.runId), turns, closes }));
    } finally {
      release.release(); await pending; storage.taskStore.listTasks = originalList; await owner.stop();
    }
    assert.equal(closes, 1); assert.equal(turns, 0);
    assert.deepEqual(result?.recentRuns?.map(run => run.runId), ['run-2'],
      'Query must retain admitted history selection and limit before asynchronous native storage reads');
  });
}
}
