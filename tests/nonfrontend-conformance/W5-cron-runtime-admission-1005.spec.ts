import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 1005 stopped Cron runtime rejects direct delete without removing persisted task', async () => {
  const home = await mkdtemp(join(root, 'cron-direct-delete-seal-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); let closes = 0;
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    uuid: () => 'retained', skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch'); }, async abortTurn() {}, async closeSession() { closes++; } });
  const { task } = await runtime.createTask({ message: 'retained', schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' } });
  await runtime.stop(); const stoppedCloses = closes;
  await assert.rejects(runtime.deleteTask({ taskId: task.taskId, stopRunning: true }), /draining/);
  assert.deepEqual((await store.listTasks()).map(row => row.taskId), [task.taskId]); assert.equal(closes, stoppedCloses);
});

test('W5 1005 stopped Cron runtime rejects direct stop mutation before gateway or storage', async () => {
  const home = await mkdtemp(join(root, 'cron-direct-stop-seal-')); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })); let aborts = 0, reads = 0;
  const read = store.listTasks.bind(store); store.listTasks = async () => { reads++; return read(); };
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, now: () => now,
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No dispatch'); }, async abortTurn() { aborts++; }, async closeSession() {} });
  await runtime.stop(); const stoppedReads = reads;
  await assert.rejects(runtime.stopTask({ taskId: 'missing' }), /draining/);
  assert.equal(aborts, 0); assert.equal(reads, stoppedReads);
});
