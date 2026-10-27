import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
for (const mode of ['manager', 'tool'] as const) {
  test(`W5 4540 native Cron ${mode} run-now owns original selection while project resolution waits`, async () => {
    const home = await mkdtemp(join(root!, 'manager-input-')), projectKey = join(home, 'project');
    const provider = createNativeCronProjectStorageProvider(), storage = provider.create({ pilotHome: home, projectKey });
    let ids = 0, effects = 0;
    const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, now: () => new Date('2026-10-24T00:00:00Z'),
      uuid: () => 'task-' + ++ids, cronStorageProvider: { ...provider, create: () => storage }, logger: { info() {}, warn() {} } });
    manager.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('No dispatch'); }, async abortTurn() { effects++; }, async closeSession() {} });
    await manager.createTask({ projectKey, message: 'Original manager selection', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    await manager.createTask({ projectKey, message: 'Other manager selection', schedule: { type: 'once', runAt: '2099-01-02T00:00:00Z' } });
    const nativeList = storage.taskStore.listTasks.bind(storage.taskStore), entered = deferred(), release = deferred(); let reads = 0;
    storage.taskStore.listTasks = async () => { const tasks = await nativeList(); if (++reads === 1) { entered.resolve(); await release.promise; } return tasks; };
    const before = await readFile(storage.paths.tasksFile), mtime = (await stat(storage.paths.tasksFile)).mtimeMs;
    const input = { taskId: 'task-1', projectKey };
    const tool = manager.getTools().find(t => t.name === 'cron_run_now')!;
    const pending = mode === 'manager' ? manager.runTaskNow(input) : tool.execute(input, { cwd: projectKey } as never);
    let childMessage: string | undefined;
    try {
      await entered.promise; assert.ok((await readFile(storage.paths.tasksFile)).equals(before)); assert.equal((await stat(storage.paths.tasksFile)).mtimeMs, mtime);
      input.taskId = 'task-2'; input.projectKey = join(home, 'late-project'); release.resolve(); await pending;
      const tasks = await nativeList(); assert.equal(tasks.length, 3); assert.equal(ids, 3); assert.equal(effects, 0);
      childMessage = tasks.find(t => t.taskId === 'task-3')?.message;
      assert.deepEqual(tasks.filter(t => t.taskId !== 'task-3').map(t => [t.taskId, t.projectKey]), [['task-1', projectKey], ['task-2', projectKey]]);
      assert.equal(tasks.find(t => t.taskId === 'task-3')?.projectKey, projectKey);
      console.log(JSON.stringify({ mode, admittedTask: 'task-1', replacement: input.taskId, childMessage, childProject: projectKey, effects }));
    } finally { release.resolve(); await pending; await manager.stop(); }
    assert.equal(childMessage, 'Original manager selection', 'Public boundary must retain original selection through project resolution');
  });
}
