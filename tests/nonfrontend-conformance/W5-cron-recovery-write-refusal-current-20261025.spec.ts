import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import type { CronTask } from '../../src/cron/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const mode of ['error', 'undefined'] as const) {
  test(`W5 current native Cron recovery ${mode} task commit refusal retains unknown history and explicit retry does not replay`, async () => {
    const home = await mkdtemp(join(root!, 'cron-recovery-write-refusal-'));
    const projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
    const task: CronTask = { schemaVersion: 1, taskId: 'original-task', message: 'Original task', status: 'running', projectKey,
      sessionKey: 'cron:original-task', channelKey: 'cron', revision: 7, timezone: 'UTC',
      schedule: { type: 'once', runAt: '2026-10-22T00:00:00Z' }, nextRunAt: '2026-10-22T00:00:00Z',
      createdAt: '2026-10-21T00:00:00.000Z', updatedAt: '2026-10-22T00:00:00.000Z', lastRunId: 'original-run' };
    await store.putTask(task);
    const originalTask = await store.getTask(task.taskId);
    assert.ok(originalTask);
    const before = await readFile(paths.tasksFile);
    const beforeMtime = (await stat(paths.tasksFile, { bigint: true })).mtimeNs;
    const refusal = mode === 'error' ? new Error('original recovery native task commit refusal') : undefined;
    const entered = deferred(), release = deferred();
    const internal = store as unknown as { writeTaskFile(file: unknown): Promise<void> };
    const write = internal.writeTaskFile.bind(store), append = store.appendRun.bind(store);
    let armed = false, writes = 0, appends = 0, effects = 0;
    store.appendRun = async record => { await append(record); appends++; armed = true; };
    internal.writeTaskFile = async file => {
      if (armed && ++writes === 1) { entered.resolve(); await release.promise; throw refusal; }
      await write(file);
    };
    const makeRuntime = (selectedStore: CronTaskStore) => {
      const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store: selectedStore,
        now: () => now, skipToolCreation: true, logger: { info() {}, warn() {} } });
      runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('Recovery cannot dispatch'); },
        async abortTurn() { assert.fail('No live effect to abort'); }, async closeSession() {} });
      return runtime;
    };
    const runtime = makeRuntime(store);
    const starting = runtime.start();
    const observed = starting.then(() => ({ rejected: false, reason: undefined }), reason => ({ rejected: true, reason }));
    let cold: CronRuntime | undefined;
    try {
      await entered.promise;
      assert.equal(runtime.start(), starting);
      assert.ok((await readFile(paths.tasksFile)).equals(before));
      assert.equal((await stat(paths.tasksFile, { bigint: true })).mtimeNs, beforeMtime);
      const reader = new CronTaskStore(paths), history = await reader.listRuns();
      assert.equal(history.length, 1); assert.equal(history[0]!.runId, 'original-run');
      assert.equal(history[0]!.outcome, 'result_unknown'); assert.equal(history[0]!.error?.code, 'cron_run_interrupted');
      assert.equal((await reader.getTask(task.taskId))?.status, 'running');
      const historyBytes = await readFile(paths.runHistoryFile);
      const historyMtime = (await stat(paths.runHistoryFile, { bigint: true })).mtimeNs;
      release.resolve();
      const failed = await observed;
      assert.equal(failed.rejected, true); assert.equal(failed.reason, refusal);
      assert.ok((await readFile(paths.tasksFile)).equals(before));
      assert.equal((await stat(paths.tasksFile, { bigint: true })).mtimeNs, beforeMtime);
      await runtime.start(); await runtime.runTickOnce();
      assert.deepEqual(await reader.getTask(task.taskId), { ...originalTask, status: 'result_unknown', updatedAt: now.toISOString() });
      assert.equal(writes, 2); assert.equal(appends, 1); assert.equal(effects, 0);
      assert.deepEqual(await reader.listRuns(), history);
      assert.ok((await readFile(paths.runHistoryFile)).equals(historyBytes));
      assert.equal((await stat(paths.runHistoryFile, { bigint: true })).mtimeNs, historyMtime);
      await runtime.stop();
      const recoveredBytes = await readFile(paths.tasksFile);
      const recoveredMtime = (await stat(paths.tasksFile, { bigint: true })).mtimeNs;
      cold = makeRuntime(new CronTaskStore(paths));
      await cold.start(); await cold.runTickOnce(); await cold.stop();
      assert.ok((await readFile(paths.tasksFile)).equals(recoveredBytes));
      assert.equal((await stat(paths.tasksFile, { bigint: true })).mtimeNs, recoveredMtime);
      assert.ok((await readFile(paths.runHistoryFile)).equals(historyBytes));
      assert.equal((await stat(paths.runHistoryFile, { bigint: true })).mtimeNs, historyMtime);
      assert.deepEqual(await reader.listRuns(), history); assert.equal(effects, 0);
      console.log(JSON.stringify({ mode, home, refusedAtNativeTaskCommit: true, exactReasonPreserved: true,
        historyAppends: appends, taskWrites: writes, retryTaskStatus: 'result_unknown', revision: originalTask.revision,
        freshNativeRuntimeSameProcess: true, repeatedStartupPreservedBytesAndNsMtime: true, effects }));
    } finally {
      release.resolve(); await observed; await runtime.stop(); await cold?.stop();
    }
  });
}
