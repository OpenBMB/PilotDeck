import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import type { CronCreateResult, CronListResult, CronRunNowResult, CronUpdateResult } from '../../src/cron/protocol/types.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const persisted = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

test('W5 4230 six native Cron tools preserve cold records CAS run-now schedule and stopped mutation refusal', async () => {
  const home = await mkdtemp(join(root!, 'cron-native-tools-')), projectKey = join(home, 'project');
  const now = new Date('2026-10-23T00:00:00Z'), provider = createNativeCronProjectStorageProvider(); let ids = 0;
  const storage = provider.create({ pilotHome: home, projectKey });
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'task-' + ++ids, cronStorageProvider: { ...provider, create: () => storage }, logger: { info() {}, warn() {} } });
  const tools = new Map(runtime.getTools().map(tool => [tool.name, tool]));
  const context = { sessionId: 'cli:original', cwd: projectKey } as PilotDeckToolRuntimeContext;
  async function execute(name: string, input: unknown) { const tool = tools.get(name); assert.ok(tool); return tool.execute(input, context); }
  const cold = () => provider.create({ pilotHome: home, projectKey }).taskStore.listTasks();
  try {
    assert.deepEqual([...tools.keys()], ['cron_create', 'cron_list', 'cron_update', 'cron_delete', 'cron_stop', 'cron_run_now']);
    const created = await execute('cron_create', { message: 'Original task', schedule: { type: 'delay', amount: 1, unit: 'hour' }, projectKey: '/caller-project' });
    const task = (created.data as CronCreateResult).task;
    assert.equal(task.taskId, 'task-1'); assert.equal(task.projectKey, projectKey); assert.equal(task.originSessionKey, 'cli:original');
    assert.equal(task.originChannelKey, 'cli'); assert.equal(task.sessionKey, 'cron:task-1'); assert.equal(task.revision, 0);
    assert.deepEqual(task.schedule, { type: 'once', runAt: '2026-10-23T01:00:00.000Z' }); assert.deepEqual(persisted(await cold()), persisted([task]));
    const listed = (await execute('cron_list', { includeHistory: true, limit: 2 })).data as CronListResult;
    assert.deepEqual(persisted(listed.tasks), persisted([task])); assert.deepEqual(listed.recentRuns, []);
    const command = { taskId: task.taskId, expectedRevision: 0, message: 'Updated task', timezone: 'UTC',
      schedule: { type: 'cron', expression: '0 1 * * *', timezone: 'UTC' } };
    const updated = (await execute('cron_update', command)).data as CronUpdateResult;
    assert.equal(updated.updated, true); if (!updated.updated) assert.fail('Expected update');
    assert.equal(updated.task.revision, 1); assert.equal(updated.task.projectKey, projectKey);
    const before = await readFile(storage.paths.tasksFile);
    assert.deepEqual((await execute('cron_update', command)).data, { updated: false, reason: 'conflict' });
    assert.ok((await readFile(storage.paths.tasksFile)).equals(before));
    assert.deepEqual(persisted(await cold()), persisted([updated.task]));
    const immediate = (await execute('cron_run_now', { taskId: task.taskId })).data as CronRunNowResult;
    assert.deepEqual(immediate, { started: true, taskId: 'task-2' });
    const afterRun = await cold(); assert.deepEqual(persisted(afterRun.find(t => t.taskId === task.taskId)), persisted(updated.task));
    const oneTime = afterRun.find(t => t.taskId === 'task-2'); assert.ok(oneTime);
    assert.deepEqual(oneTime.schedule, { type: 'once', runAt: now.toISOString() }); assert.equal(oneTime.message, 'Updated task');
    assert.equal(oneTime.originSessionKey, 'cli:original'); assert.equal(oneTime.projectKey, projectKey);
    assert.deepEqual((await execute('cron_stop', { taskId: 'missing', runId: 'missing-run' })).data,
      { stopped: false, taskId: 'missing', runId: 'missing-run' });
    assert.deepEqual((await execute('cron_run_now', { taskId: 'missing' })).data, { started: false, reason: 'not_found' });
    for (const taskId of ['task-2', 'task-1']) assert.deepEqual((await execute('cron_delete', { taskId, stopRunning: true })).data, { deleted: true, stoppedRunId: undefined });
    assert.deepEqual((await execute('cron_delete', { taskId: 'task-1' })).data, { deleted: false, stoppedRunId: undefined });
    assert.deepEqual(await cold(), []); assert.deepEqual(await storage.taskStore.listRuns(10), []);
    await runtime.stop(); const stoppedBytes = await readFile(storage.paths.tasksFile), stoppedMtime = (await stat(storage.paths.tasksFile)).mtimeMs;
    for (const [name, input] of [['cron_create', { message: 'late', schedule: { type: 'delay', amount: 1, unit: 'hour' } }],
      ['cron_update', command], ['cron_delete', { taskId: 'task-1' }], ['cron_stop', { taskId: 'task-1' }], ['cron_run_now', { taskId: 'task-1' }]] as const) {
      await assert.rejects(execute(name, input), /draining or stopped/);
    }
    assert.ok((await readFile(storage.paths.tasksFile)).equals(stoppedBytes)); assert.equal((await stat(storage.paths.tasksFile)).mtimeMs, stoppedMtime);
    assert.deepEqual((await execute('cron_list', { includeHistory: true })).data, { tasks: [], recentRuns: [] });
    assert.equal(ids, 2); assert.equal(runtime.getActiveRunCount(), 0);
  } finally { await runtime.stop(); }
});
