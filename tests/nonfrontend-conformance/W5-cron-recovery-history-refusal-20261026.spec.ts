import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import type { CronTask } from '../../src/cron/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root);
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const mode of ['before-append', 'after-append'] as const) {
  test(`W5 native Cron recovery ${mode} history refusal retries one interrupted record without dispatch`, async () => {
    const home = await mkdtemp(join(root!, 'cron-recovery-history-')), projectKey = join(home, 'project');
    const now = new Date('2026-10-26T00:00:00Z');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
    const task: CronTask = { schemaVersion: 1, taskId: 'original-task', message: 'Original task', status: 'running', projectKey,
      sessionKey: 'cron:original-task', channelKey: 'cron', revision: 7, timezone: 'UTC',
      schedule: { type: 'once', runAt: '2026-10-25T00:00:00Z' }, nextRunAt: '2026-10-25T00:00:00Z',
      createdAt: '2026-10-24T00:00:00.000Z', updatedAt: '2026-10-25T00:00:00.000Z', lastRunId: 'original-run' };
    await store.putTask(task);
    await writeFile(paths.runHistoryFile, '');
    const originalTask = await store.getTask(task.taskId);
    assert.ok(originalTask);
    const before = await readFile(paths.tasksFile), beforeMtime = (await stat(paths.tasksFile, { bigint: true })).mtimeNs;
    const initialHistory = await readFile(paths.runHistoryFile);
    const entered = deferred(), release = deferred(), original = new Error('original recovery history ' + mode + ' refusal');
    const append = store.appendRun.bind(store);
    let attempts = 0, committed = 0, effects = 0;
    store.appendRun = async record => {
      attempts++;
      if (attempts === 1) {
        if (mode === 'after-append') { await append(record); committed++; }
        entered.resolve(); await release.promise; throw original;
      }
      await append(record); committed++;
    };
    const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
      now: () => now, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('Recovery must not dispatch'); },
      async abortTurn() { assert.fail('No live effect to abort'); }, async closeSession() {} });
    const starting = runtime.start(), observed = starting.then(() => undefined, error => error);
    try {
      await entered.promise; assert.equal(runtime.start(), starting);
      assert.ok((await readFile(paths.tasksFile)).equals(before));
      assert.equal((await stat(paths.tasksFile, { bigint: true })).mtimeNs, beforeMtime);
      const reader = new CronTaskStore(paths), heldHistory = await reader.listRuns();
      assert.equal(heldHistory.length, mode === 'after-append' ? 1 : 0);
      const heldBytes = await readFile(paths.runHistoryFile), heldMtime = (await stat(paths.runHistoryFile, { bigint: true })).mtimeNs;
      if (mode === 'before-append') assert.ok(heldBytes.equals(initialHistory));
      else {
        assert.equal(heldHistory[0]!.runId, 'original-run'); assert.equal(heldHistory[0]!.outcome, 'result_unknown');
        assert.equal(heldHistory[0]!.error?.code, 'cron_run_interrupted');
      }
      release.resolve(); assert.equal(await observed, original);
      assert.ok((await readFile(paths.tasksFile)).equals(before));
      assert.equal((await stat(paths.tasksFile, { bigint: true })).mtimeNs, beforeMtime);
      assert.ok((await readFile(paths.runHistoryFile)).equals(heldBytes));
      await runtime.start(); await runtime.runTickOnce();
      assert.deepEqual(await reader.getTask(task.taskId), { ...originalTask, status: 'result_unknown', updatedAt: now.toISOString() });
      const history = await reader.listRuns();
      assert.equal(history.length, 1); assert.equal(history[0]!.runId, 'original-run');
      assert.equal(history[0]!.outcome, 'result_unknown'); assert.equal(history[0]!.error?.code, 'cron_run_interrupted');
      assert.equal(committed, 1); assert.equal(attempts, mode === 'before-append' ? 2 : 1); assert.equal(effects, 0);
      if (mode === 'after-append') {
        assert.ok((await readFile(paths.runHistoryFile)).equals(heldBytes));
        assert.equal((await stat(paths.runHistoryFile, { bigint: true })).mtimeNs, heldMtime);
      }
      console.log(JSON.stringify({ mode, home, exactStartFailure: true, taskUnchangedAfterRefusal: true,
        appendAttempts: attempts, nativeAppends: committed, finalHistoryRows: history.length,
        taskStatus: 'result_unknown', revision: originalTask.revision, effects }));
    } finally { release.resolve(); await observed; await runtime.stop(); }
  });
}
