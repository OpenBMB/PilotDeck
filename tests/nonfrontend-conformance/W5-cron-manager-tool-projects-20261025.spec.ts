import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import type { CronListResult, CronTask, CronUpdateInput, CronUpdateResult } from '../../src/cron/protocol/types.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

test('W5 native Cron Manager rejects cross-project task ambiguity while actual tools select cwd and preserve per-project revision', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-manager-tool-projects-'));
  const projects = [join(home, 'first'), join(home, 'second')], provider = createNativeCronProjectStorageProvider();
  const stores = projects.map(projectKey => provider.create({ pilotHome: home, projectKey }));
  const now = new Date('2026-10-25T00:00:00Z'), taskId = 'same-task-id';
  const tasks: CronTask[] = projects.map((projectKey, index) => ({ schemaVersion: 1, taskId, projectKey,
    sessionKey: 'cron:same-task-id', channelKey: 'cron', originSessionKey: 'cli:project-' + index, originChannelKey: 'cli',
    message: 'Original project ' + index, status: 'scheduled', revision: index,
    schedule: { type: 'once', runAt: '2026-10-25T01:00:00.000Z' },
    timezone: 'UTC', nextRunAt: '2026-10-25T01:00:00.000Z', createdAt: now.toISOString(), updatedAt: now.toISOString() }));
  for (const [index, store] of stores.entries()) await store.taskStore.putTask(tasks[index]);
  const snapshot = () => Promise.all(stores.map(async store => ({ bytes: await readFile(store.paths.tasksFile), mtime: (await stat(store.paths.tasksFile, { bigint: true })).mtimeNs })));
  const before = await snapshot(); let decisions = 0, ids = 0;
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, now: () => now, uuid: () => { ids++; return 'unused'; },
    logger: { info() {}, warn() {} } });
  const registry = new ToolRegistry(); for (const tool of manager.getTools()) registry.register(tool);
  const runtime = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled project selection' } }; } });
  const context = (index: number): PilotDeckToolRuntimeContext => ({ sessionId: 'cli:project-' + index, turnId: 'tools', cwd: projects[index],
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projects[index], mode: 'bypassPermissions', bypassAvailable: true }) });
  const execute = (index: number, id: string, name: string, input: unknown) => runtime.execute({ id, name, input }, context(index));
  const edit = { taskId, expectedRevision: 0, message: 'Scoped first edit', schedule: tasks[0].schedule };
  try {
    for (const projectKey of projects) await manager.listTasks({ projectKey });
    assert.equal((await manager.listTasks()).tasks.length, 2);
    // Deliberately omit the required project field to characterize the untyped boundary.
    await assert.rejects(manager.updateTask(edit as unknown as CronUpdateInput), /task id is ambiguous across projects/);
    await assert.rejects(manager.deleteTask({ taskId }), /task id is ambiguous across projects/);
    await assert.rejects(manager.runTaskNow({ taskId }), /task id is ambiguous across projects/);
    await assert.rejects(manager.stopTask({ taskId }), /run identifier is ambiguous across projects/);
    assert.deepEqual(await snapshot(), before); assert.equal(ids, 0);
    const invalid = await execute(0, 'foreign-project-field', 'cron_update', { ...edit, projectKey: projects[1] });
    assert.equal(invalid.type, 'error'); if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
    assert.equal(decisions, 0); assert.deepEqual(await snapshot(), before);
    const updated = await execute(0, 'first-update', 'cron_update', edit);
    assert.equal(updated.type, 'success'); if (updated.type !== 'success') assert.fail('Expected scoped update');
    const outcome = updated.data as CronUpdateResult; assert.equal(outcome.updated, true);
    if (!outcome.updated) assert.fail('Expected first project update');
    assert.equal(updated.toolCallId, 'first-update'); assert.equal(outcome.task.projectKey, projects[0]); assert.equal(outcome.task.revision, 1);
    assert.equal(outcome.task.originSessionKey, tasks[0].originSessionKey);
    const afterUpdate = await snapshot(); assert.deepEqual(afterUpdate[1], before[1]);
    const stale = await execute(1, 'second-stale-update', 'cron_update', edit);
    assert.equal(stale.type, 'success'); if (stale.type === 'success') assert.deepEqual(stale.data, { updated: false, reason: 'conflict' });
    const afterConflict = await snapshot(); assert.deepEqual(afterConflict[0], afterUpdate[0]);
    assert.deepEqual(JSON.parse(afterConflict[1].bytes.toString()), JSON.parse(before[1].bytes.toString()));
    for (const index of [0, 1]) {
      const listed = await execute(index, 'list-' + index, 'cron_list', { includeHistory: true });
      assert.equal(listed.type, 'success'); if (listed.type !== 'success') assert.fail('Expected scoped list');
      const list = listed.data as CronListResult; assert.equal(list.tasks.length, 1); assert.deepEqual(list.recentRuns, []);
      assert.equal(list.tasks[0].projectKey, projects[index]); assert.equal(list.tasks[0].message, index === 0 ? edit.message : tasks[1].message);
    }
    const deleted = await execute(0, 'first-delete', 'cron_delete', { taskId });
    assert.equal(deleted.type, 'success'); if (deleted.type === 'success') assert.deepEqual(deleted.data, { deleted: true, stoppedRunId: undefined });
    assert.deepEqual(await stores[0].taskStore.listTasks(), []); assert.deepEqual((await snapshot())[1], afterConflict[1]);
    const unscoped = await manager.updateTask({ ...edit, expectedRevision: 1, message: 'Unscoped remaining project edit' } as unknown as CronUpdateInput);
    assert.deepEqual(unscoped, { updated: false, reason: 'not_found' });
    const unique = await manager.updateTask({ ...edit, projectKey: projects[1], expectedRevision: 1, message: 'Explicit remaining project edit' });
    assert.equal(unique.updated, true); if (unique.updated) { assert.equal(unique.task.projectKey, projects[1]); assert.equal(unique.task.revision, 2); }
    assert.equal(decisions, 5); assert.equal(ids, 0);
    t.diagnostic(JSON.stringify({ nativeProjects: 2, sameTaskId: true, unscopedAmbiguityRefusals: 4, actualToolCwdSelection: true,
      foreignProjectInputRefusedBeforePermission: true, firstRevision: outcome.task.revision, secondRevision: unique.updated ? unique.task.revision : null,
      foreignBytesAndNsMtimePreservedDuringOtherProjectMutation: true, conflictTaskValuesPreserved: true,
      conflictFileBytesChanged: !afterConflict[1].bytes.equals(before[1].bytes), uniqueUnscopedUpdate: unscoped,
      decisions, generatedIds: ids, schedulerStarts: 0, modelCalls: 0 }));
  } finally { await manager.stop(); registry.dispose(); }
});
