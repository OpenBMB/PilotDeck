import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {defaultCronConfig} from '../../src/cron/config/parseCronConfig.js';
import {CronRuntime} from '../../src/cron/runtime/CronRuntime.js';
import {resolveCronPaths} from '../../src/cron/storage/CronPaths.js';
import {CronTaskStore} from '../../src/cron/storage/CronTaskStore.js';

const now = new Date('2026-10-29T00:00:00Z');
const capture = file => ({bytes: fs.readFileSync(file).toString('base64'),
  mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)});

async function fixture(mode) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `cron-duplicate-${mode}-`));
  const projectKey = path.join(home, 'project'); fs.mkdirSync(projectKey);
  const paths = resolveCronPaths({pilotHome: home, projectKey}), store = new CronTaskStore(paths);
  const task = {schemaVersion: 1, taskId: 'original', message: 'original message', status: 'scheduled',
    projectKey, sessionKey: 'cron:original', channelKey: 'cron', revision: 0, timezone: 'UTC',
    schedule: {type: 'once', runAt: '2026-10-30T00:00:00Z'}, nextRunAt: '2026-10-30T00:00:00Z',
    createdAt: '2026-10-28T00:00:00Z', updatedAt: '2026-10-28T00:00:00Z'};
  await store.putTask(task);
  let effects = 0, closes = 0;
  const runtime = new CronRuntime({config: defaultCronConfig(), pilotHome: home, projectKey,
    store, now: () => now, skipToolCreation: true, logger: {info() {}, warn() {}}});
  runtime.bindAgentGateway({async *submitTurn() { effects++; }, async abortTurn() { effects++; },
    async closeSession() { closes++; }});
  return {home, projectKey, paths, store, task, runtime, effects: () => effects, closes: () => closes};
}

for (const mode of ['same-revision', 'different-revision', 'running']) {
  test(`W5 native Cron refuses ${mode} duplicate identity before CAS or startup recovery`, async () => {
    const f = await fixture(mode);
    const first = {...f.task, ...(mode === 'running' ? {status: 'running', lastRunId: 'original-run'} : {})};
    const second = {...first, message: 'second original', revision: mode === 'different-revision' ? 7 : 0};
    fs.writeFileSync(f.paths.tasksFile, JSON.stringify({schemaVersion: 1, tasks: [first, second]}));
    const before = capture(f.paths.tasksFile), observations = {mode, before};
    try {
      await assert.rejects(f.store.listTasks(), /Duplicate cron taskId/);
      let callbacks = 0;
      await assert.rejects(f.store.updateTask('original', current => { callbacks++; return current; }), /Duplicate cron taskId/);
      assert.equal(callbacks, 0);
      await assert.rejects(f.runtime.updateTask({taskId: 'original', projectKey: f.projectKey,
        expectedRevision: 0, message: 'must not overwrite either record',
        schedule: {type: 'once', runAt: '2026-10-31T00:00:00Z'}}), /Duplicate cron taskId/);
      await assert.rejects(f.runtime.start(), /Duplicate cron taskId/);
      assert.deepEqual(capture(f.paths.tasksFile), before);
      assert.equal(fs.existsSync(f.paths.runHistoryFile), false);
      assert.deepEqual({effects: f.effects(), closes: f.closes()}, {effects: 0, closes: 0});
      observations.refusedBeforeCallbacksAndEffects = true;
      observations.after = capture(f.paths.tasksFile);
      // Explicitly correct only the test-owned corrupt source, retaining its original bytes above.
      fs.writeFileSync(f.paths.tasksFile, JSON.stringify({schemaVersion: 1, tasks: [f.task]}));
      const updated = await f.runtime.updateTask({taskId: 'original', projectKey: f.projectKey,
        expectedRevision: 0, message: 'explicit correction',
        schedule: {type: 'once', runAt: '2026-10-31T00:00:00Z'}});
      assert.equal(updated.updated, true); assert.equal(updated.task.revision, 1);
      const stale = await f.runtime.updateTask({taskId: 'original', projectKey: f.projectKey,
        expectedRevision: 0, message: 'stale must conflict',
        schedule: {type: 'once', runAt: '2026-10-31T00:00:00Z'}});
      assert.deepEqual(stale, {updated: false, reason: 'conflict'});
      const tasks = await f.store.listTasks();
      assert.equal(tasks.length, 1); assert.equal(tasks[0].message, 'explicit correction');
      observations.correctedRevision = tasks[0].revision; observations.stale = stale;
      observations.effects = f.effects();
    } finally {
      await f.runtime.stop();
      fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify(observations, null, 2));
    }
  });
}

test('W5 Cron refuses callback-created duplicate identity before native publication', async () => {
  const f = await fixture('write-collision');
  try {
    await f.store.putTask({...f.task, taskId: 'second', sessionKey: 'cron:second'});
    const before = capture(f.paths.tasksFile);
    await assert.rejects(f.store.updateTask('second', current => ({...current, taskId: 'original'})), /Duplicate cron taskId/);
    assert.deepEqual(capture(f.paths.tasksFile), before);
    assert.deepEqual((await f.store.listTasks()).map(task => task.taskId).sort(), ['original', 'second']);
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({callbackCollisionRefused: true, before,
      after: capture(f.paths.tasksFile), effects: f.effects()}));
  } finally { await f.runtime.stop(); }
});
