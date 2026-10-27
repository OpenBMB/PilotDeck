import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

for (const mode of ['runtime', 'manager-scoped', 'manager-global'] as const) {
  test(`W5 Cron ${mode} held history query and stop have distinct admission and drain behavior`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'query-stop-'));
    const projectKey = join(home, 'project'), native = createNativeCronProjectStorageProvider();
    const storage = native.create({ pilotHome: home, projectKey }), config = defaultCronConfig();
    const manager = mode === 'runtime' ? undefined : createCronManager({ pilotHome: home, config,
      cronStorageProvider: { ...native, create: () => storage } });
    const owner = manager ?? createCronRuntime({ pilotHome: home, projectKey, config, store: storage.taskStore, skipToolCreation: true });
    let effects = 0;
    owner.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    await storage.taskStore.appendRun({ schemaVersion: 1, runId: 'original-run', taskId: 'original-task',
      sessionKey: 'original-session', projectKey, startedAt: '2026-10-25T00:00:00Z', outcome: 'completed' });
    if (manager) await manager.listTasks({ projectKey });
    const snapshot = async () => ({ bytes: await readFile(storage.paths.runHistoryFile), mtime: (await stat(storage.paths.runHistoryFile)).mtimeMs });
    const before = await snapshot(), entered = deferred(), release = deferred();
    const originalHistory = storage.taskStore.listRuns.bind(storage.taskStore);
    let historyReads = 0, held = true;
    storage.taskStore.listRuns = async limit => {
      historyReads++;
      if (held) { entered.resolve(); await release.promise; }
      return originalHistory(limit);
    };
    let querySettled = false;
    const query = owner.listTasks({ includeHistory: true, limit: 1,
      ...(mode === 'manager-scoped' ? { projectKey } : {}) }).finally(() => { querySettled = true; });
    try {
      await entered.promise;
      const stopping = owner.stop();
      assert.equal(owner.stop(), stopping);
      await stopping;
      assert.equal(querySettled, false); assert.equal(historyReads, 1); assert.equal(effects, 0);
      assert.deepEqual(await snapshot(), before);
      held = false; release.resolve();
      const result = await query;
      assert.deepEqual(result.tasks, []);
      assert.deepEqual(result.recentRuns?.map(run => run.runId), ['original-run']);
      const lateInput = { includeHistory: true, limit: 1, ...(mode === 'manager-scoped' ? { projectKey } : {}) };
      if (mode === 'manager-scoped') {
        await assert.rejects(owner.listTasks(lateInput), /draining|stopped/);
        assert.equal(historyReads, 1);
      } else {
        const late = await owner.listTasks(lateInput);
        assert.deepEqual(late, mode === 'runtime' ? result : { tasks: [], recentRuns: [] });
        assert.equal(historyReads, mode === 'runtime' ? 2 : 1);
      }
      assert.deepEqual(await snapshot(), before); assert.equal(effects, 0);
    } finally {
      held = false; release.resolve(); await query;
      storage.taskStore.listRuns = originalHistory; await owner.stop();
    }
  });
}
