import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type {
  CronCreateResult,
  CronDeleteResult,
  CronListResult,
  CronRunNowResult,
  CronStopResult,
  CronUpdateResult,
} from '../../src/cron/protocol/types.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root);

test('W5 current Cron ToolRuntime six-wrapper metadata and result identity matrix', async () => {
  const home = await mkdtemp(join(root!, 'cron-tool-metadata-'));
  const projectKey = join(home, 'project');
  const provider = createNativeCronProjectStorageProvider();
  const now = new Date('2026-10-25T00:00:00Z');
  let sequence = 0;
  const cron = createCronRuntime({
    config: defaultCronConfig(),
    pilotHome: home,
    projectKey,
    now: () => now,
    uuid: () => `metadata-${++sequence}`,
    cronStorageProvider: provider,
    logger: { info() {}, warn() {} },
  });
  const registry = new ToolRegistry();
  for (const tool of cron.getTools()) registry.register(tool);
  const names = ['cron_create', 'cron_list', 'cron_update', 'cron_delete', 'cron_stop', 'cron_run_now'];
  assert.deepEqual(cron.getTools().map(tool => tool.name), names);
  assert.deepEqual(registry.list().map(tool => tool.name), [...names].sort());
  for (const tool of registry.list()) {
    assert.equal(tool.inputSchema.additionalProperties, false, `${tool.name} must reject unknown fields`);
    assert.ok(tool.description, `${tool.name} metadata must include a description`);
  }

  let permissionCalls = 0;
  const runtime = new ToolRuntime(registry, { async decide() {
    permissionCalls++;
    return { type: 'allow', reason: { type: 'runtime', message: 'bounded metadata matrix' } };
  } });
  const context: PilotDeckToolRuntimeContext = {
    sessionId: 'cli:metadata',
    turnId: 'metadata-turn',
    cwd: projectKey,
    permissionMode: 'bypassPermissions',
    now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }),
  };
  const execute = (id: string, name: string, input: unknown) => runtime.execute({ id, name, input }, context);
  try {
    const invalid = await execute('invalid', 'cron_create', { message: 'x', unexpected: true });
    assert.equal(invalid.type, 'error');
    if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
    assert.equal(permissionCalls, 0, 'schema refusal precedes permission');

    const created = await execute('create-call', 'cron_create', {
      message: 'metadata original',
      schedule: { type: 'delay', amount: 1, unit: 'hour' },
    });
    assert.equal(created.type, 'success');
    assert.equal(created.toolCallId, 'create-call');
    assert.equal(created.toolName, 'cron_create');
    const createdData = created.type === 'success' ? created.data as CronCreateResult : undefined;
    assert.equal(createdData?.task.projectKey, projectKey);
    const taskId = createdData?.task.taskId ?? '';

    const listed = await execute('list-call', 'cron_list', { includeHistory: true });
    assert.equal(listed.type, 'success');
    assert.equal(listed.toolCallId, 'list-call');
    assert.equal(listed.toolName, 'cron_list');
    const listedData = listed.type === 'success' ? listed.data as CronListResult : undefined;
    assert.equal(listedData?.tasks.length, 1);

    const updated = await execute('update-call', 'cron_update', {
      taskId,
      expectedRevision: 0,
      message: 'metadata updated',
      schedule: { type: 'once', runAt: '2026-10-25T02:00:00.000Z' },
    });
    assert.equal(updated.type, 'success');
    assert.equal(updated.toolCallId, 'update-call');
    assert.equal(updated.toolName, 'cron_update');
    const updatedData = updated.type === 'success' ? updated.data as CronUpdateResult : undefined;
    assert.equal(updatedData?.updated, true);

    const deleted = await execute('delete-call', 'cron_delete', { taskId });
    assert.equal(deleted.type, 'success');
    assert.equal(deleted.toolCallId, 'delete-call');
    assert.equal(deleted.toolName, 'cron_delete');
    const deletedData = deleted.type === 'success' ? deleted.data as CronDeleteResult : undefined;
    assert.equal(deletedData?.deleted, true);

    const stopped = await execute('stop-call', 'cron_stop', { taskId: 'missing-task', runId: 'missing-run' });
    assert.equal(stopped.type, 'success');
    assert.equal(stopped.toolCallId, 'stop-call');
    assert.equal(stopped.toolName, 'cron_stop');
    const stoppedData = stopped.type === 'success' ? stopped.data as CronStopResult : undefined;
    assert.equal(stoppedData?.stopped, false);

    const runNow = await execute('run-now-call', 'cron_run_now', { taskId: 'missing-task' });
    assert.equal(runNow.type, 'success');
    assert.equal(runNow.toolCallId, 'run-now-call');
    assert.equal(runNow.toolName, 'cron_run_now');
    const runNowData = runNow.type === 'success' ? runNow.data as CronRunNowResult : undefined;
    assert.equal(runNowData?.started, false);
    assert.equal(permissionCalls, 6);
  } finally {
    await cron.stop();
    registry.dispose();
  }
});
