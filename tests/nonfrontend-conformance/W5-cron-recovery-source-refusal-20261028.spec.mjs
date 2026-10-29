import assert from 'node:assert/strict';
import {mkdtemp, readFile, stat, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {defaultCronConfig} from '../../src/cron/config/parseCronConfig.js';
import {CronRuntime} from '../../src/cron/runtime/CronRuntime.js';
import {resolveCronPaths} from '../../src/cron/storage/CronPaths.js';
import {CronTaskStore} from '../../src/cron/storage/CronTaskStore.js';

for (const [mode, damaged] of [
  ['unterminated', '{"schemaVersion":1'],
  ['malformed', '{broken}\n'],
  ['unsupported', '{"schemaVersion":999}\n'],
]) {
  test(`W5 native Cron startup refuses ${mode} history before recovery mutation and explicit restoration never dispatches`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-recovery-source-'));
    const projectKey = join(home, 'project');
    const paths = resolveCronPaths({pilotHome: home, projectKey});
    const store = new CronTaskStore(paths);
    const now = new Date('2026-10-28T00:00:00Z');
    const task = {schemaVersion: 1, taskId: 'original-task', message: 'Original task',
      status: 'running', projectKey, sessionKey: 'cron:original-task', channelKey: 'cron',
      revision: 7, timezone: 'UTC', schedule: {type: 'once', runAt: '2026-10-27T00:00:00Z'},
      nextRunAt: '2026-10-27T00:00:00Z', createdAt: '2026-10-26T00:00:00Z',
      updatedAt: '2026-10-27T00:00:00Z', lastRunId: 'original-run'};
    await store.putTask(task);
    await writeFile(paths.runHistoryFile, damaged);
    const beforeTask = await readFile(paths.tasksFile);
    const beforeTaskMtime = (await stat(paths.tasksFile, {bigint: true})).mtimeNs;
    const beforeHistory = await readFile(paths.runHistoryFile);
    const beforeHistoryMtime = (await stat(paths.runHistoryFile, {bigint: true})).mtimeNs;
    let effects = 0;
    let closes = 0;
    const makeRuntime = () => {
      const runtime = new CronRuntime({config: defaultCronConfig(), pilotHome: home,
        projectKey, store: new CronTaskStore(paths), now: () => now, skipToolCreation: true,
        logger: {info() {}, warn() {}}});
      runtime.bindAgentGateway({
        async *submitTurn() { effects++; assert.fail('Recovery must not dispatch'); },
        async abortTurn() { assert.fail('No original live turn to abort'); },
        async closeSession() { closes++; },
      });
      return runtime;
    };
    const runtime = makeRuntime();
    let fresh;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        await assert.rejects(runtime.start(), error => error.code === 'SOURCE_INCOMPLETE');
        assert.ok((await readFile(paths.tasksFile)).equals(beforeTask));
        assert.equal((await stat(paths.tasksFile, {bigint: true})).mtimeNs, beforeTaskMtime);
        assert.ok((await readFile(paths.runHistoryFile)).equals(beforeHistory));
        assert.equal((await stat(paths.runHistoryFile, {bigint: true})).mtimeNs, beforeHistoryMtime);
        assert.equal(effects, 0);
        assert.equal(closes, 0);
      }
      await writeFile(paths.runHistoryFile, '');
      await runtime.start();
      await runtime.runTickOnce();
      const history = await store.listRuns();
      assert.equal(history.length, 1);
      assert.equal(history[0].runId, task.lastRunId);
      assert.equal(history[0].outcome, 'result_unknown');
      assert.equal(history[0].error?.code, 'cron_run_interrupted');
      assert.equal((await store.getTask(task.taskId)).status, 'result_unknown');
      assert.equal((await store.getTask(task.taskId)).revision, 7);
      await runtime.stop();
      const recoveredTask = await readFile(paths.tasksFile);
      const recoveredHistory = await readFile(paths.runHistoryFile);
      const recoveredTaskMtime = (await stat(paths.tasksFile, {bigint: true})).mtimeNs;
      const recoveredHistoryMtime = (await stat(paths.runHistoryFile, {bigint: true})).mtimeNs;
      fresh = makeRuntime();
      await fresh.start();
      await fresh.runTickOnce();
      await fresh.stop();
      assert.ok((await readFile(paths.tasksFile)).equals(recoveredTask));
      assert.ok((await readFile(paths.runHistoryFile)).equals(recoveredHistory));
      assert.equal((await stat(paths.tasksFile, {bigint: true})).mtimeNs, recoveredTaskMtime);
      assert.equal((await stat(paths.runHistoryFile, {bigint: true})).mtimeNs, recoveredHistoryMtime);
      assert.deepEqual(await store.listRuns(), history);
      assert.equal(effects, 0);
      console.log(JSON.stringify({mode, home, refusedStarts: 2,
        refusalCode: 'SOURCE_INCOMPLETE', refusalPreservedBytesAndNsMtime: true,
        explicitRestoration: 'empty-history-test-owned-source', finalHistoryRows: history.length,
        outcome: history[0].outcome, taskRevision: 7, effects,
        freshRuntimeSameProcess: true, repeatedStartupPreservedBytesAndNsMtime: true}));
    } finally {
      await runtime.stop();
      await fresh?.stop();
    }
  });
}
