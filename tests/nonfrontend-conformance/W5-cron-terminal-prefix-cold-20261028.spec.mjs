import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, stat, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {resolveCronPaths} from '../../src/cron/storage/CronPaths.js';
import {CronTaskStore} from '../../src/cron/storage/CronTaskStore.js';

const worker = new URL('./W5-cron-terminal-prefix-cold-worker-20261028.mjs', import.meta.url);
for (const [mode, tail, reason] of [
  ['malformed', '{broken}\n', 'malformed_record'],
  ['unterminated', '{"schemaVersion":1', 'unterminated_tail'],
]) {
  test(`W5 cold Cron ${mode} tail blocks existing terminal cleanup and restored source cleans once without dispatch`, async () => {
    const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, `cron-terminal-${mode}-`));
    const projectKey = join(root, 'project');
    const paths = resolveCronPaths({pilotHome: root, projectKey});
    const store = new CronTaskStore(paths);
    const task = {schemaVersion: 1, taskId: 'original-task', message: 'Original task', status: 'running',
      projectKey, sessionKey: 'cron:original-task', channelKey: 'cron', revision: 7, timezone: 'UTC',
      schedule: {type: 'once', runAt: '2026-10-27T00:00:00Z'}, nextRunAt: '2026-10-27T00:00:00Z',
      createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-27T00:00:00Z', lastRunId: 'original-run'};
    const terminal = {schemaVersion: 1, taskId: task.taskId, runId: task.lastRunId, sessionKey: task.sessionKey,
      projectKey, startedAt: task.updatedAt, finishedAt: '2026-10-27T00:01:00Z', outcome: 'success'};
    await store.putTask(task);
    const prefix = JSON.stringify(terminal) + '\n';
    await writeFile(paths.runHistoryFile, prefix + tail);
    const beforeTask = await readFile(paths.tasksFile);
    const beforeHistory = await readFile(paths.runHistoryFile);
    const taskMtime = (await stat(paths.tasksFile, {bigint: true})).mtimeNs;
    const historyMtime = (await stat(paths.runHistoryFile, {bigint: true})).mtimeNs;
    await writeFile(join(root, 'input-task.json'), beforeTask);
    await writeFile(join(root, 'input-history.jsonl'), beforeHistory);
    await writeFile(join(root, 'restored-history.jsonl'), prefix);
    const runs = [];
    const launch = async label => {
      const resultPath = join(root, `${label}.json`);
      const child = spawn(process.execPath, [worker.pathname, root, projectKey, resultPath],
        {env: {...process.env, NODE_OPTIONS: ''}, stdio: ['ignore', 'pipe', 'pipe']});
      let stdout = '', stderr = '';
      child.stdout.on('data', bytes => { stdout += bytes; });
      child.stderr.on('data', bytes => { stderr += bytes; });
      const exit = await new Promise(resolve => child.once('close', (code, signal) => resolve({code, signal})));
      assert.deepEqual(exit, {code: 0, signal: null}, stderr);
      const result = JSON.parse(await readFile(resultPath, 'utf8'));
      const receipt = {label, argv: [process.execPath, worker.pathname, root, projectKey, resultPath],
        ...result, exitCode: exit.code, signal: exit.signal, stdout, stderr};
      runs.push(receipt);
      await writeFile(join(root, 'child-receipts.json'), JSON.stringify(runs, null, 2) + '\n');
      return result;
    };
    for (const label of ['refusal1', 'refusal2']) {
      const result = await launch(label);
      assert.deepEqual([result.state, result.code, result.reason, result.effects, result.closesBeforeStop, result.closes],
        ['refused', 'SOURCE_INCOMPLETE', reason, 0, 0, 1]);
      assert.ok((await readFile(paths.tasksFile)).equals(beforeTask));
      assert.ok((await readFile(paths.runHistoryFile)).equals(beforeHistory));
      assert.equal((await stat(paths.tasksFile, {bigint: true})).mtimeNs, taskMtime);
      assert.equal((await stat(paths.runHistoryFile, {bigint: true})).mtimeNs, historyMtime);
    }
    await writeFile(paths.runHistoryFile, prefix);
    const restoredMtime = (await stat(paths.runHistoryFile, {bigint: true})).mtimeNs;
    const recovered = await launch('restored');
    assert.deepEqual([recovered.state, recovered.effects, recovered.closes], ['started', 0, 1]);
    assert.equal(await store.getTask(task.taskId), undefined);
    assert.deepEqual(await store.listRuns(), [{...terminal, error: undefined}]);
    assert.equal(await readFile(paths.runHistoryFile, 'utf8'), prefix);
    assert.equal((await stat(paths.runHistoryFile, {bigint: true})).mtimeNs, restoredMtime);
    const cleanedTasks = await readFile(paths.tasksFile);
    const cleanedMtime = (await stat(paths.tasksFile, {bigint: true})).mtimeNs;
    const cold = await launch('cold-after-cleanup');
    assert.deepEqual([cold.state, cold.effects, cold.closes], ['started', 0, 0]);
    assert.ok((await readFile(paths.tasksFile)).equals(cleanedTasks));
    assert.equal((await stat(paths.tasksFile, {bigint: true})).mtimeNs, cleanedMtime);
    assert.equal(await readFile(paths.runHistoryFile, 'utf8'), prefix);
    assert.equal((await stat(paths.runHistoryFile, {bigint: true})).mtimeNs, restoredMtime);
    assert.equal(new Set(runs.map(run => run.pid)).size, 4);
    console.log(JSON.stringify({mode, root, pids: runs.map(run => run.pid), refusedStarts: 2,
      originalTerminalRetained: true, refusedStartupCloses: 0, refusedStopCloses: 1,
      restoredCloses: 1, coldCloses: 0, effects: 0,
      taskRevisionBeforeRecovery: 7, wholeItemPassed: false}));
  });
}
