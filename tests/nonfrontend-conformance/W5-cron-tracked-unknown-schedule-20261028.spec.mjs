import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createCronRuntime} from '../../src/cron/runtime/CronRuntime.js';
import {defaultCronConfig} from '../../src/cron/config/parseCronConfig.js';
import {resolveCronPaths} from '../../src/cron/storage/CronPaths.js';
import {CronTaskStore} from '../../src/cron/storage/CronTaskStore.js';

async function outcome(operation) {
  try {return {accepted: true, value: await operation()};}
  catch (error) {return {accepted: false, error: {name: error.name, message: error.message}};}
}

test('W5 tracked Cron create and update reject unsupported schedule before mutation and retain valid revision control', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'cron-unknown-schedule-'));
  const projectKey = path.join(home, 'project'), paths = resolveCronPaths({pilotHome: home, projectKey});
  const store = new CronTaskStore(paths), observed = {home, projectKey};
  let sequence = 0, failure;
  const runtime = createCronRuntime({pilotHome: home, projectKey, config: defaultCronConfig(),
    store, skipToolCreation: true, uuid: () => `original-${++sequence}`});
  try {
    const valid = {type: 'once', runAt: '2099-01-01T00:00:00Z'};
    const original = (await runtime.createTask({message: 'original', schedule: valid})).task;
    const before = fs.readFileSync(paths.tasksFile), mtime = String(fs.statSync(paths.tasksFile, {bigint: true}).mtimeNs);
    const unsupported = {type: 'future-v99', expression: '0 0 * * *'};
    observed.create = await outcome(() => runtime.createTask({message: 'invalid-create', schedule: unsupported}));
    observed.update = await outcome(() => runtime.updateTask({projectKey, taskId: original.taskId,
      expectedRevision: 0, message: 'invalid-update', schedule: unsupported}));
    observed.afterAttempts = await store.listTasks();
    observed.bytesPreserved = before.equals(fs.readFileSync(paths.tasksFile));
    observed.mtimePreserved = mtime === String(fs.statSync(paths.tasksFile, {bigint: true}).mtimeNs);
    assert.equal(observed.create.accepted, false, JSON.stringify(observed));
    assert.equal(observed.update.accepted, false, JSON.stringify(observed));
    assert.match(observed.create.error.message, /Unsupported Cron schedule type/);
    assert.match(observed.update.error.message, /Unsupported Cron schedule type/);
    assert.equal(observed.bytesPreserved, true); assert.equal(observed.mtimePreserved, true);
    assert.deepEqual(JSON.parse(JSON.stringify(observed.afterAttempts)), JSON.parse(JSON.stringify([original])));
    observed.validUpdate = await runtime.updateTask({projectKey, taskId: original.taskId,
      expectedRevision: 0, message: 'valid-successor', schedule: valid});
    assert.equal(observed.validUpdate.updated, true); assert.equal(observed.validUpdate.task.revision, 1);
    assert.equal(observed.validUpdate.task.message, 'valid-successor');
    observed.stale = await runtime.updateTask({projectKey, taskId: original.taskId,
      expectedRevision: 0, message: 'stale', schedule: valid});
    assert.deepEqual(observed.stale, {updated: false, reason: 'conflict'});
    observed.cold = await new CronTaskStore(paths).getTask(original.taskId);
    assert.deepEqual(observed.cold, observed.validUpdate.task);
    assert.deepEqual(await store.listRuns(), []);
  } catch (error) {failure = error.stack ?? String(error); throw error;}
  finally {
    await runtime.stop();
    fs.writeFileSync(path.join(home, 'observations.json'), JSON.stringify({...observed, failure: failure ?? null}, null, 2));
  }
});
