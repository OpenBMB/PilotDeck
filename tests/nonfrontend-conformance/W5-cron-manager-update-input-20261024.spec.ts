import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

function barrier() {
  let release!: () => void;
  return { promise: new Promise<void>(resolve => { release = resolve; }), release: () => release() };
}

for (const mode of ['manager', 'tool'] as const) {
  test(`W5 Cron ${mode} update retains admitted selection revision and nested schedule during resolution`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'manager-update-input-'));
    const projectKey = join(home, 'project'), native = createNativeCronProjectStorageProvider();
    const storage = native.create({ pilotHome: home, projectKey }), overrides = new SessionConfigOverrides();
    const closes: string[] = []; let ids = 0, effects = 0;
    const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
      sessionOverrides: overrides, now: () => new Date('2026-10-24T00:00:00Z'), uuid: () => 'task-' + ++ids,
      cronStorageProvider: { ...native, create: () => storage }, logger: { info() {}, warn() {} } });
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; },
      async closeSession(input) { closes.push(input.sessionKey); } });
    const first = (await manager.createTask({ projectKey, message: 'First seed',
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } })).task;
    const second = (await manager.createTask({ projectKey, message: 'Second seed',
      schedule: { type: 'once', runAt: '2099-01-02T00:00:00Z' } })).task;
    const seedUpdate = await manager.updateTask({ projectKey, taskId: second.taskId, expectedRevision: 0,
      message: 'Second revision one', schedule: { type: 'once', runAt: '2099-01-03T00:00:00Z' } });
    assert.equal(seedUpdate.updated, true);
    const before = await readFile(storage.paths.tasksFile), entered = barrier(), release = barrier();
    const list = storage.taskStore.listTasks.bind(storage.taskStore); let reads = 0;
    storage.taskStore.listTasks = async () => {
      const tasks = await list();
      if (++reads === 1) { entered.release(); await release.promise; }
      return tasks;
    };
    const input = { projectKey, taskId: first.taskId, expectedRevision: 0, message: 'Admitted update',
      schedule: { type: 'once' as const, runAt: '2099-02-01T00:00:00Z' } };
    const pending = mode === 'manager' ? manager.updateTask(input)
      : manager.getTools().find(tool => tool.name === 'cron_update')!.execute(input, { cwd: projectKey } as never);
    let tasks: Awaited<ReturnType<typeof list>> = [];
    try {
      await entered.promise;
      assert.ok((await readFile(storage.paths.tasksFile)).equals(before));
      input.taskId = second.taskId; input.expectedRevision = 1; input.message = 'Later update';
      input.schedule.runAt = '2099-03-01T00:00:00Z';
      release.release(); await pending;
      tasks = (await list()).sort((left, right) => left.taskId.localeCompare(right.taskId));
      assert.equal(tasks.length, 2); assert.equal(effects, 0);
      assert.ok(tasks.every(task => task.projectKey === projectKey && task.status === 'scheduled'));
      t.diagnostic(JSON.stringify({ mode, admittedTask: first.taskId, admittedRevision: 0,
        tasks: tasks.map(task => ({ taskId: task.taskId, revision: task.revision, message: task.message, schedule: task.schedule })), effects }));
    } finally { release.release(); await pending; await manager.stop(); }
    assert.deepEqual(closes.sort(), [first.sessionKey, second.sessionKey].sort());
    assert.equal(overrides.get(first.sessionKey), undefined); assert.equal(overrides.get(second.sessionKey), undefined);
    assert.deepEqual(tasks.map(task => ({ taskId: task.taskId, revision: task.revision, message: task.message, schedule: task.schedule })),
      [{ taskId: first.taskId, revision: 1, message: 'Admitted update', schedule: { type: 'once', runAt: '2099-02-01T00:00:00Z' } },
        { taskId: second.taskId, revision: 1, message: 'Second revision one', schedule: { type: 'once', runAt: '2099-01-03T00:00:00Z' } }],
      'Manager and actual update tool must retain command input before asynchronous project/task resolution');
  });
}
