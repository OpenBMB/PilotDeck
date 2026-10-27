import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import type { CronRunNowResult } from '../../src/cron/protocol/types.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 actual ToolRuntime Cron run-now stop waits native terminal commit then delete preserves original identities', async () => {
  const home = await mkdtemp(join(root!, 'tool-terminal-')), projectKey = join(home, 'project');
  const provider = createNativeCronProjectStorageProvider(), storage = provider.create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-25T00:00:00Z'), overrides = new SessionConfigOverrides();
  const submitted = gate(), terminalEntered = gate(), terminalRelease = gate(), turnRelease = gate();
  const aborts: unknown[] = [], closes: string[] = [], requests: unknown[] = [];
  let ids = 0, decisions = 0, stopSettled = false;
  const append = storage.taskStore.appendRun.bind(storage.taskStore);
  storage.taskStore.appendRun = async record => { terminalEntered.resolve(); await terminalRelease.promise; return append(record); };
  const cron = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'tool-terminal-' + ++ids, sessionOverrides: overrides,
    cronStorageProvider: { ...provider, create: () => storage }, logger: { info() {}, warn() {} } });
  cron.bindAgentGateway({ async *submitTurn(input) {
    requests.push(input); submitted.resolve(); await turnRelease.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
  }, async abortTurn(input) { aborts.push(input); turnRelease.resolve(); },
  async closeSession(input) { closes.push(input.sessionKey); } });
  const registry = new ToolRegistry(); for (const tool of cron.getTools()) registry.register(tool);
  const runtime = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled local permission' } }; } });
  const context: PilotDeckToolRuntimeContext = { sessionId: 'cli:terminal', turnId: 'terminal-tool-turn', cwd: projectKey,
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
  const execute = (id: string, name: string, input: unknown) => runtime.execute({ id, name, input }, context);
  const cold = () => provider.create({ pilotHome: home, projectKey }).taskStore;
  const coldTask = async (taskId: string) => (await cold().listTasks()).find(task => task.taskId === taskId);
  let stopping: ReturnType<typeof execute> | undefined;
  try {
    const { task } = await cron.createTask({ message: 'original repeating source', schedule: { type: 'cron', expression: '0 * * * *' },
      projectKey, sessionKey: context.sessionId, channelKey: 'cli' });
    const originalBytes = await readFile(storage.paths.tasksFile), originalMtime = (await stat(storage.paths.tasksFile, { bigint: true })).mtimeNs;
    const invalid = await execute('invalid-now', 'cron_run_now', { taskId: task.taskId, projectKey: '/outside' });
    assert.equal(invalid.type, 'error'); if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
    assert.equal(decisions, 0); assert.ok((await readFile(storage.paths.tasksFile)).equals(originalBytes));
    assert.equal((await stat(storage.paths.tasksFile, { bigint: true })).mtimeNs, originalMtime);
    const result = await execute('run-now-call', 'cron_run_now', { taskId: task.taskId });
    assert.equal(result.type, 'success'); assert.equal(result.toolCallId, 'run-now-call'); assert.equal(result.toolName, 'cron_run_now');
    if (result.type !== 'success') assert.fail('Expected run-now result');
    const created = result.data as CronRunNowResult; assert.equal(created.started, true); assert.equal(created.taskId, 'tool-terminal-2');
    assert.equal(requests.length, 0, 'run-now admits a separate due one-time task before scheduler tick');
    const tasks = await cold().listTasks(), source = tasks.find(x => x.taskId === task.taskId), child = tasks.find(x => x.taskId === created.taskId);
    assert.deepEqual(JSON.parse(JSON.stringify(source)), JSON.parse(JSON.stringify(task))); assert.ok(child);
    assert.deepEqual(child.schedule, { type: 'once', runAt: now.toISOString() }); assert.equal(child.message, task.message);
    assert.equal(child.originSessionKey, task.originSessionKey); assert.equal(child.originChannelKey, task.originChannelKey);
    await cron.runTickOnce(); await submitted.promise;
    const runId = (await coldTask(child.taskId))?.lastRunId; assert.equal(runId, 'tool-terminal-3');
    stopping = execute('stop-call', 'cron_stop', { taskId: child.taskId, runId });
    void stopping.then(() => { stopSettled = true; });
    await terminalEntered.promise; await new Promise(resolve => setImmediate(resolve));
    assert.equal(stopSettled, false); assert.equal((await coldTask(child.taskId))?.status, 'running');
    assert.deepEqual(await cold().listRuns(), []); assert.ok(overrides.get(child.sessionKey));
    assert.deepEqual(aborts, [{ sessionKey: child.sessionKey, runId }]);
    terminalRelease.resolve(); const stopped = await stopping;
    assert.equal(stopped.type, 'success'); assert.equal(stopped.toolCallId, 'stop-call'); assert.equal(stopped.toolName, 'cron_stop');
    if (stopped.type === 'success') assert.deepEqual(stopped.data, { stopped: true, taskId: child.taskId, runId, deletedOneTimeTask: true });
    assert.equal(await coldTask(child.taskId), undefined); assert.equal(overrides.get(child.sessionKey), undefined);
    const history = await cold().listRuns(); assert.equal(history.length, 1); assert.equal(history[0].outcome, 'stopped');
    assert.equal(history[0].taskId, child.taskId); assert.equal(history[0].runId, runId); assert.equal(history[0].sessionKey, child.sessionKey);
    const deleted = await execute('delete-call', 'cron_delete', { taskId: task.taskId });
    assert.equal(deleted.type, 'success'); assert.equal(deleted.toolCallId, 'delete-call'); assert.equal(deleted.toolName, 'cron_delete');
    if (deleted.type === 'success') assert.deepEqual(deleted.data, { deleted: true, stoppedRunId: undefined });
    assert.deepEqual(await cold().listTasks(), []); assert.deepEqual(await cold().listRuns(), history);
    assert.deepEqual(closes, [child.sessionKey, task.sessionKey]); assert.equal(decisions, 3);
    assert.equal(requests.length, 1); assert.equal(cron.getActiveRunCount(), 0);
    console.log(JSON.stringify({ runNowCreatedSeparateTask: true, terminalHeldStopPending: true, writesHistory: 1,
      originalTaskPreservedUntilDelete: true, wrapperCommands: ['cron_run_now', 'cron_stop', 'cron_delete'], decisions, requests: requests.length, closes }));
  } finally { turnRelease.resolve(); terminalRelease.resolve(); await stopping; await cron.stop(); registry.dispose(); }
});
