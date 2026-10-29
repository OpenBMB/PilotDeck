import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { defaultCronConfig } from '../../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../../src/cron/runtime/CronProjectStorageProvider.js';

const [home, mode] = process.argv.slice(2);
const keepAlive = setInterval(() => undefined, 1000);
const projectKey = join(home, 'project');
const schedule = { type: 'once', runAt: '2099-01-01T00:00:00Z' };
const native = createNativeCronProjectStorageProvider();
let armed = false;
let dispatches = 0;
const manager = createCronManager({ pilotHome: home, config: defaultCronConfig(), logger: { info() {}, warn() {} },
  cronStorageProvider: { ...native, create(input) {
    const storage = native.create(input);
    const store = storage.taskStore;
    const write = store.writeTaskFile.bind(store);
    store.writeTaskFile = async file => {
      await write(file);
      if (mode === 'owner' && armed) {
        process.send({ phase: 'committed-before-return', pid: process.pid });
        await new Promise(() => undefined);
      }
    };
    return storage;
  } } });
manager.bindAgentGateway({ async *submitTurn() { dispatches++; assert.fail('Future task must not execute'); },
  async abortTurn() { assert.fail('No run to abort'); }, async closeSession() {} });
try {
  await manager.start();
  const before = await manager.listTasks({ projectKey, includeHistory: true });
  assert.equal(before.tasks[0].revision, 0);
  const go = once(process, 'message');
  process.send({ phase: 'ready', pid: process.pid, revision: before.tasks[0].revision });
  await go;
  armed = true;
  process.send({ phase: 'attempting', pid: process.pid });
  const result = await manager.updateTask({ projectKey, taskId: 'original', expectedRevision: 0,
    message: mode, schedule });
  if (mode === 'owner') assert.fail('Owner update must stay held before public return');
  assert.deepEqual(result, { updated: false, reason: 'conflict' });
  const afterStale = await manager.listTasks({ projectKey, includeHistory: true });
  assert.equal(afterStale.tasks[0].revision, 1);
  assert.equal(afterStale.tasks[0].message, 'owner');
  const successor = await manager.updateTask({ projectKey, taskId: 'original', expectedRevision: 1,
    message: 'successor', schedule });
  assert.equal(successor.updated, true);
  const final = await manager.listTasks({ projectKey, includeHistory: true });
  assert.equal(final.tasks[0].revision, 2);
  assert.equal(final.tasks[0].message, 'successor');
  assert.deepEqual(final.recentRuns, []);
  assert.equal(dispatches, 0);
  await manager.stop();
  process.send({ phase: 'done', pid: process.pid, result, afterStale: afterStale.tasks,
    successor, final: final.tasks, history: final.recentRuns, dispatches });
} finally {
  await manager.stop();
  clearInterval(keepAlive);
  process.disconnect();
}
