import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import type { CronCreateResult, CronListResult, CronUpdateResult } from '../../src/cron/protocol/types.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const persisted = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

test('W5 actual ToolRuntime Cron schema permission CAS and stopped errors preserve native records and result identities', async () => {
  const home = await mkdtemp(join(root!, 'cron-tool-runtime-')), projectKey = join(home, 'project');
  const now = new Date('2026-10-25T00:00:00Z'), provider = createNativeCronProjectStorageProvider();
  const storage = provider.create({ pilotHome: home, projectKey }); let ids = 0, decisions = 0, puts = 0, updates = 0;
  const put = storage.taskStore.putTask.bind(storage.taskStore), update = storage.taskStore.updateTask.bind(storage.taskStore);
  storage.taskStore.putTask = async (...args) => { puts++; return put(...args); };
  storage.taskStore.updateTask = async (...args) => { updates++; return update(...args); };
  const cron = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'actual-tool-' + ++ids, cronStorageProvider: { ...provider, create: () => storage }, logger: { info() {}, warn() {} } });
  const registry = new ToolRegistry(); for (const tool of cron.getTools()) registry.register(tool);
  let deny = true;
  const runtime = new ToolRuntime(registry, { async decide() { decisions++;
    const reason = { type: 'runtime' as const, message: 'controlled permission' };
    return deny ? { type: 'deny', reason, message: 'original denial' } : { type: 'allow', reason };
  } });
  const context: PilotDeckToolRuntimeContext = { sessionId: 'cli:actual', turnId: 'tool-turn', cwd: projectKey,
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
  const command = { message: 'original message', schedule: { type: 'delay', amount: 1, unit: 'hour' } };
  const execute = (id: string, name: string, input: unknown) => runtime.execute({ id, name, input }, context);
  const cold = () => provider.create({ pilotHome: home, projectKey }).taskStore.listTasks();
  try {
    const invalid = await execute('invalid', 'cron_create', { ...command, projectKey: '/not-a-tool-input' });
    assert.equal(invalid.type, 'error'); if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
    assert.equal(decisions, 0); assert.equal(puts, 0); assert.equal(ids, 0); assert.deepEqual(await cold(), []);
    const denied = await execute('denied', 'cron_create', command);
    assert.equal(denied.type, 'error'); if (denied.type === 'error') { assert.equal(denied.error.code, 'permission_denied'); assert.equal(denied.error.message, 'original denial'); }
    assert.equal(decisions, 1); assert.equal(puts, 0); assert.equal(ids, 0);
    deny = false;
    const created = await execute('created', 'cron_create', command);
    assert.equal(created.type, 'success'); assert.equal(created.toolCallId, 'created'); assert.equal(created.toolName, 'cron_create');
    if (created.type !== 'success') assert.fail('Expected create');
    const task = (created.data as CronCreateResult).task;
    assert.equal(task.taskId, 'actual-tool-1'); assert.equal(task.projectKey, projectKey); assert.equal(task.revision, 0);
    assert.equal(task.originSessionKey, context.sessionId); assert.equal(task.originChannelKey, 'cli');
    assert.deepEqual(task.schedule, { type: 'once', runAt: '2026-10-25T01:00:00.000Z' });
    assert.deepEqual(persisted(await cold()), persisted([task]));
    const edit = { taskId: task.taskId, expectedRevision: 0, message: 'edited message',
      schedule: { type: 'once', runAt: '2026-10-25T02:00:00.000Z' } };
    const updated = await execute('updated', 'cron_update', edit); assert.equal(updated.type, 'success');
    if (updated.type !== 'success') assert.fail('Expected update result');
    const outcome = updated.data as CronUpdateResult;
    assert.equal(outcome.updated, true); if (!outcome.updated) assert.fail('Expected updated task');
    assert.equal(outcome.task.revision, 1); assert.equal(outcome.task.message, edit.message);
    const before = await readFile(storage.paths.tasksFile);
    const conflict = await execute('conflict', 'cron_update', edit);
    assert.equal(conflict.type, 'success'); assert.equal(conflict.toolCallId, 'conflict');
    if (conflict.type === 'success') assert.deepEqual(conflict.data, { updated: false, reason: 'conflict' });
    assert.ok((await readFile(storage.paths.tasksFile)).equals(before));
    assert.deepEqual(persisted(await cold()), persisted([outcome.task]));
    await cron.stop(); const stoppedBytes = await readFile(storage.paths.tasksFile), stoppedMtime = (await stat(storage.paths.tasksFile)).mtimeMs;
    const stopped = await execute('stopped', 'cron_update', { ...edit, expectedRevision: 1 });
    assert.equal(stopped.type, 'error'); assert.equal(stopped.toolCallId, 'stopped'); assert.equal(stopped.toolName, 'cron_update');
    if (stopped.type === 'error') { assert.equal(stopped.error.code, 'tool_execution_failed'); assert.match(stopped.error.message, /draining or stopped/); }
    const listed = await execute('listed', 'cron_list', { includeHistory: true }); assert.equal(listed.type, 'success');
    if (listed.type === 'success') assert.deepEqual(persisted(listed.data as CronListResult), persisted({ tasks: [outcome.task], recentRuns: [] }));
    assert.ok((await readFile(storage.paths.tasksFile)).equals(stoppedBytes)); assert.equal((await stat(storage.paths.tasksFile)).mtimeMs, stoppedMtime);
    assert.equal(decisions, 6); assert.equal(puts, 1); assert.equal(updates, 2); assert.equal(ids, 1); assert.equal(cron.getActiveRunCount(), 0);
  } finally { await cron.stop(); registry.dispose(); }
});
