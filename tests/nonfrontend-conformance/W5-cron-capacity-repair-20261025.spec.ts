import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

test('W5 repaired Cron Manager reserves cross-project capacity until a pending claim rejects', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'manager-capacity-'));
  const projects = [join(home, 'one'), join(home, 'two')];
  const stores = projects.map(projectKey => new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })));
  const native = createNativeCronProjectStorageProvider();
  let serial = 0, release!: () => void, entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const acquired = new Promise<void>(resolve => { entered = resolve; });
  const failure = new Error('controlled pending claim refusal');
  const manager = new CronManager({ pilotHome: home, config: { ...defaultCronConfig(), maxConcurrentRuns: 1 },
    uuid: () => `manager-capacity-${++serial}`, logger: { info() {}, warn() {} },
    cronStorageProvider: { ...native, create: input => ({ paths: resolveCronPaths(input),
      taskStore: stores[projects.indexOf(input.projectKey)] }) } });
  const submitted: string[] = [];
  manager.bindAgentGateway({
    async *submitTurn(input: { projectKey: string }) {
      submitted.push(input.projectKey);
      yield { type: 'turn_completed', usage: {}, finishReason: 'completed' };
    },
    async abortTurn() { return { aborted: true }; },
    async closeSession() {},
  } as never);
  const nativeLock = stores[0].withTaskExecutionLock.bind(stores[0]);
  try {
    const tasks = [];
    for (const projectKey of projects) tasks.push((await manager.createTask({ projectKey, message: 'due',
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } })).task);
    await manager.start();
    stores[0].withTaskExecutionLock = async () => { entered(); await gate; throw failure; };
    for (let index = 0; index < 2; index++) await stores[index].updateTask(tasks[index].taskId,
      task => ({ ...task, nextRunAt: '2020-01-01T00:00:00Z' }));
    await manager.runTickOnce();
    await acquired;
    assert.deepEqual(submitted, []);
    const deferred = await stores[1].getTask(tasks[1].taskId);
    assert.equal(deferred?.status, 'scheduled');
    assert.ok(Date.parse(deferred!.nextRunAt!) > Date.now(), 'Another project must defer while the claim is pending');
    release();
    stores[0].withTaskExecutionLock = nativeLock;
    await stores[0].updateTask(tasks[0].taskId, task => ({ ...task, nextRunAt: '2099-01-01T00:00:00Z' }));
    for (let attempt = 0; attempt < 40 && submitted.length === 0; attempt++) {
      await delay(10);
      await stores[1].updateTask(tasks[1].taskId, task => ({ ...task, nextRunAt: '2020-01-01T00:00:00Z' }));
      await manager.runTickOnce();
    }
    await manager.stop();
    assert.deepEqual(submitted, [projects[1]], 'Rejected acquisition must release capacity');
    assert.deepEqual(await stores[0].listRuns(), []);
    assert.equal((await stores[1].listRuns()).length, 1);
  } finally {
    release();
    stores[0].withTaskExecutionLock = nativeLock;
    await manager.stop();
  }
});
