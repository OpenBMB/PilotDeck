import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-25T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const persisted = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
function context(cwd: string): PilotDeckToolRuntimeContext {
  return { sessionId: 'cli:original', turnId: 'original-turn', cwd, permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd, mode: 'bypassPermissions', bypassAvailable: true }) };
}

test('W5 actual Cron run-now stop delete wrappers retain native business results without scheduled execution', async () => {
  const home = await mkdtemp(join(root!, 'cron-control-wrappers-')), projectKey = join(home, 'project');
  const provider = createNativeCronProjectStorageProvider(), storage = provider.create({ pilotHome: home, projectKey });
  let ids = 0, decisions = 0;
  const cron = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'wrapper-' + ++ids, cronStorageProvider: { ...provider, create: () => storage }, logger: { info() {}, warn() {} } });
  const registry = new ToolRegistry(); for (const tool of cron.getTools()) registry.register(tool);
  const runtime = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled' } }; } });
  const ctx = context(projectKey), cold = () => provider.create({ pilotHome: home, projectKey }).taskStore.listTasks();
  async function execute(id: string, name: string, input: unknown, expected: unknown) {
    const result = await runtime.execute({ id, name, input }, ctx);
    assert.equal(result.type, 'success'); assert.equal(result.toolCallId, id); assert.equal(result.toolName, name);
    if (result.type !== 'success') assert.fail('Expected business result');
    assert.deepEqual(result.data, expected); assert.deepEqual(result.content, [{ type: 'json', value: expected }]);
  }
  try {
    const { task } = await cron.createTask({ projectKey, message: 'scheduled original', sessionKey: ctx.sessionId,
      schedule: { type: 'cron', expression: '0 1 * * *', timezone: 'UTC' } });
    await execute('immediate', 'cron_run_now', { taskId: task.taskId }, { started: true, taskId: 'wrapper-2' });
    const tasks = await cold(); assert.equal(tasks.length, 2);
    assert.deepEqual(persisted(tasks.find(item => item.taskId === task.taskId)), persisted(task));
    const immediate = tasks.find(item => item.taskId === 'wrapper-2'); assert.ok(immediate);
    assert.deepEqual(immediate.schedule, { type: 'once', runAt: now.toISOString() });
    assert.equal(immediate.message, task.message); assert.equal(immediate.projectKey, projectKey);
    const before = await readFile(storage.paths.tasksFile), mtime = (await stat(storage.paths.tasksFile)).mtimeMs;
    await execute('stop-missing', 'cron_stop', { taskId: 'missing', runId: 'missing-run' }, { stopped: false, taskId: 'missing', runId: 'missing-run' });
    await execute('run-missing', 'cron_run_now', { taskId: 'missing' }, { started: false, reason: 'not_found' });
    assert.ok((await readFile(storage.paths.tasksFile)).equals(before)); assert.equal((await stat(storage.paths.tasksFile)).mtimeMs, mtime);
    for (const taskId of ['wrapper-2', task.taskId]) await execute('delete-' + taskId, 'cron_delete', { taskId, stopRunning: true }, { deleted: true, stoppedRunId: undefined });
    await execute('delete-missing', 'cron_delete', { taskId: task.taskId }, { deleted: false, stoppedRunId: undefined });
    assert.deepEqual(await cold(), []); assert.deepEqual(await storage.taskStore.listRuns(10), []);
    await cron.stop(); const stopped = await readFile(storage.paths.tasksFile), stoppedMtime = (await stat(storage.paths.tasksFile)).mtimeMs;
    for (const name of ['cron_run_now', 'cron_stop', 'cron_delete']) {
      const result = await runtime.execute({ id: 'stopped-' + name, name, input: { taskId: task.taskId } }, ctx);
      assert.equal(result.type, 'error'); assert.equal(result.toolCallId, 'stopped-' + name); assert.equal(result.toolName, name);
      if (result.type === 'error') { assert.equal(result.error.code, 'tool_execution_failed'); assert.match(result.error.message, /draining or stopped/); }
    }
    assert.ok((await readFile(storage.paths.tasksFile)).equals(stopped)); assert.equal((await stat(storage.paths.tasksFile)).mtimeMs, stoppedMtime);
    assert.equal(decisions, 9); assert.equal(ids, 2); assert.equal(cron.getActiveRunCount(), 0);
  } finally { await cron.stop(); registry.dispose(); }
});

test('W5 actual Cron Manager late permission allow after stop refuses before project allocation or registration', async () => {
  const home = await mkdtemp(join(root!, 'cron-manager-late-permission-')), projectKey = join(home, 'project');
  const provider = createNativeCronProjectStorageProvider(), entered = deferred(), release = deferred();
  let creates = 0, registrations = 0, ids = 0, decisions = 0;
  const manager = new CronManager({ config: defaultCronConfig(), pilotHome: home, now: () => now, uuid: () => 'late-' + ++ids,
    cronStorageProvider: { ...provider, create(options) { creates++; return provider.create(options); },
      async recordProjectKey(options) { registrations++; await provider.recordProjectKey(options); } }, logger: { info() {}, warn() {} } });
  const registry = new ToolRegistry(); for (const tool of manager.getTools()) registry.register(tool);
  const runtime = new ToolRuntime(registry, { async decide() { decisions++; entered.resolve(); await release.promise;
    return { type: 'allow', reason: { type: 'runtime', message: 'late controlled allow' } }; } });
  const pending = runtime.execute({ id: 'late-create', name: 'cron_create', input: { message: 'late', schedule: { type: 'delay', amount: 1, unit: 'hour' } } }, context(projectKey));
  try {
    await entered.promise; const stopped = manager.stop(); await stopped;
    assert.equal(manager.stop(), stopped); assert.equal(creates, 0); assert.equal(registrations, 0);
    release.resolve(); const result = await pending;
    assert.equal(result.type, 'error'); assert.equal(result.toolCallId, 'late-create'); assert.equal(result.toolName, 'cron_create');
    if (result.type === 'error') { assert.equal(result.error.code, 'tool_execution_failed'); assert.equal(result.error.message, 'Cron manager is draining.'); }
    assert.equal(decisions, 1); assert.equal(creates, 0); assert.equal(registrations, 0); assert.equal(ids, 0);
    assert.deepEqual(await provider.listProjectKeys({ pilotHome: home }), []);
    assert.deepEqual(await manager.listTasks({ includeHistory: true }), { tasks: [], recentRuns: [] });
  } finally { release.resolve(); await pending; await manager.stop(); registry.dispose(); }
});
