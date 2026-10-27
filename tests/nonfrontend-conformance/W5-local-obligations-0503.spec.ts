import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig, parseCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { migrateCronStores } from '../../src/cron/storage/CronStoreMigration.js';
import { defaultAlwaysOnConfig, parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryStateStore, defaultDiscoveryState } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { evaluateAlwaysOnDiscoveryGates } from '../../src/always-on/runtime/DiscoveryGates.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { isRuntimeRecord } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { createCronUpdateTool } from '../../src/cron/tool/CronUpdateTool.js';
import type { CronTask } from '../../src/cron/protocol/types.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';
import { SignalWatcher } from '../../src/always-on/runtime/SignalWatcher.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';
import { createAlwaysOnWorkspaceTool } from '../../src/always-on/tool/AlwaysOnWorkspaceTool.js';
import { existsSync } from 'node:fs';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { readdir } from 'node:fs/promises';
import { CronFire } from '../../src/cron/runtime/CronFire.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';
import { createAlwaysOnReportTool } from '../../src/always-on/tool/AlwaysOnReportTool.js';
import { createNativeGoalRuntime } from '../../src/goal/runtime/NativeGoalRuntime.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { InMemorySessionEventStore } from '../../src/session/events/InMemorySessionEventStore.js';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { JsonlWorkflowEventStore } from '../../src/workflow/storage/JsonlWorkflowEventStore.js';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { acquireDiscoveryLock, releaseDiscoveryLock } from '../../src/always-on/runtime/DiscoveryFire.js';
import { JsonlSessionPersistence } from '../../src/session/persistence/JsonlSessionPersistence.js';
import { SopStateStore } from '../../src/sop/staffdeck/SopStateStore.js';
import { SkillManager } from '../../src/extension/skills/SkillManager.js';
import { migrateSkillsToPilotDeck } from '../../src/extension/skills/migrateSkills.js';
import { PluginRegistry } from '../../src/extension/plugins/runtime/PluginRegistry.js';
import { startLocalSopV4 } from '../../src/sop/execution/localSopV4.js';
import { SopExecutionHost } from '../../src/sop/execution/SopExecutionHost.js';
import { SopExecutionClient, type SopCall } from '../../src/sop/execution/SopExecutionClient.js';
import { createServer } from 'node:net';
import { parseModulesConfig } from '../../src/pilot/config/parseModulesConfig.js';
import { SessionGoalBundle } from '../../src/cli/SessionGoalBundle.js';
import { SessionPlanTodoBundle } from '../../src/cli/SessionPlanTodoBundle.js';
import { composeWorkflow } from '../../src/workflow/runtime/WorkflowComposition.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { createSopNodeExecutor } from '../../src/sop/execution/createSopNodeExecutor.js';
import { createNodeExecutionWorldBundle } from '../../src/tool/execution-world/ExecutionWorldBundle.js';
import { createTaskCreateTool, createTaskListTool, createTaskOutputTool, createTaskWaitTool, createTaskStopTool } from '../../src/tool/builtin/taskTools.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { validateModuleAssembly } from '../../src/composition/moduleAssembly.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root, 'W5-owned artifact root required');
const now = new Date('2026-10-23T00:00:00.000Z');
const directory = (prefix: string) => mkdtemp(join(root, prefix));
const put = async (path: string, value: unknown) => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value), 'utf8');
};
const task = (projectKey: string, extra: Partial<CronTask> = {}): CronTask => ({
  schemaVersion: 1, taskId: 'task', message: 'Local proof', status: 'scheduled',
  sessionKey: 'cron:task', channelKey: 'cron', projectKey, timezone: 'UTC', revision: 0,
  schedule: { type: 'once', runAt: now.toISOString() }, nextRunAt: now.toISOString(),
  createdAt: now.toISOString(), updatedAt: now.toISOString(), ...extra,
});

test('W5 0533 actual Gateway goal and todo tools share original live sink while cold query exposes durable fact boundary', async () => {
  const home = await directory('gateway-goal-todo-query-'); const sessionId = 'original-goal-todo'; const observed: any[] = [];
  const configPath = join(home, 'pilotdeck.yaml');
  await put(configPath, { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: { capabilities: {
      supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 } } } } } } });
  const model = { providerId: 'test', getCapabilities: () => ({ supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 }),
    getMultimodal: () => ({}), getProviderProtocol: () => 'openai' as const, getProviderBaseUrl: () => 'http://127.0.0.1:1',
    async complete() { throw Error('Unexpected complete'); }, async *stream(request: any) {
      observed.push(request); const text = JSON.stringify(request.messages);
      const name = !text.includes('"tool_result"') ? 'create_goal' : !text.includes('w5-todo-written') ? 'todo_write' : undefined;
      yield { type: 'message_start', role: 'assistant' };
      if (name) {
        assert.ok(request.tools.some((tool: any) => tool.name === name));
        const toolCall = { id: name === 'create_goal' ? 'w5-goal-written' : 'w5-todo-written', name,
          input: name === 'create_goal' ? { id: 'original-goal', objective: 'Original local durable goal' }
            : { todos: [{ id: 'original-todo', content: 'Original local todo', status: 'pending' }] } };
        yield { type: 'tool_call_start', id: toolCall.id, name }; yield { type: 'tool_call_end', toolCall };
        yield { type: 'message_end', finishReason: 'tool_call' };
      } else { yield { type: 'text_delta', text: 'Original goal and todo recorded.' }; yield { type: 'message_end', finishReason: 'stop' }; }
    } };
  const options = { projectRoot: home, pilotHome: home, fallbackProjectRoot: home, permissionMode: 'bypassPermissions' as const,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }),
    __testModelInvocationProviderFactory: () => [model] as never };
  const sink = new RuntimeEntityStore(); const local = createLocalGateway({ ...options, entityStore: sink }); let durable: any;
  try {
    await local.ready; const events: any[] = [];
    for await (const event of local.gateway.submitTurn({ projectKey: home, sessionKey: sessionId, runId: 'original-goal-todo-run',
      channelKey: 'local', message: 'Record original local goal and todo.' })) events.push(event);
    assert.equal(events.filter(event => event.type === 'tool_call_finished').length, 2);
    const query = { projectId: home, sessionId, sourceId: 'runtime-live', limit: 1 };
    for (const entityType of ['goal', 'plan-todo']) {
      const page = await local.gateway.entitiesQueryV2({ ...query, entityType });
      assert.equal(page.records.length, 1); assert.equal(page.durability, 'memory'); assert.notEqual(page.completeness, 'complete');
      assert.equal((page.records[0].data.entityChange as any).entity.type, entityType);
      assert.equal(sink.query({ projectId: home, sessionId, entityType }).records.length, 1);
    }
    const before = sink.query({ projectId: home, sessionId }).records; const modelCount = observed.length;
    durable = await local.gateway.entitiesQueryV2({ projectId: home, sessionId, entityType: 'session.entry', limit: 1000 });
    assert.equal(durable.durability, 'durable'); assert.ok(durable.records.length > 0);
    const first = await local.gateway.entitiesQueryV2({ projectId: home, sessionId, sourceId: 'runtime-live', limit: 1 });
    assert.ok(first.nextCursor); const second = await local.gateway.entitiesQueryV2({ projectId: home, sessionId, sourceId: 'runtime-live', limit: 1, cursor: first.nextCursor });
    assert.equal(second.records.length, 1); assert.notEqual(first.records[0].eventId, second.records[0].eventId);
    await assert.rejects(local.gateway.entitiesQueryV2({ projectId: home, sessionId: 'foreign', sourceId: 'runtime-live', limit: 1, cursor: first.nextCursor }),
      error => (error as any).code === 'ENTITY_CURSOR_UNAVAILABLE');
    await assert.rejects(local.gateway.entitiesQueryV2({ projectId: home + '/foreign', sessionId, sourceId: 'runtime-live' }),
      error => (error as any).code === 'ENTITY_SCOPE_DENIED');
    assert.deepEqual(sink.query({ projectId: home, sessionId }).records, before); assert.equal(observed.length, modelCount);
  } finally { await local.dispose(); }
  const cold = createLocalGateway(options); const modelCount = observed.length;
  try {
    await cold.ready;
    for (const entityType of ['goal', 'plan-todo']) {
      const page = await cold.gateway.entitiesQueryV2({ projectId: home, sessionId, sourceId: 'runtime-live', entityType });
      assert.equal(page.completeness, 'unavailable'); assert.equal(page.records.length, 0); assert.ok(page.reasons.includes('entity_history_unavailable'));
    }
    const restored = await cold.gateway.entitiesQueryV2({ projectId: home, sessionId, entityType: 'session.entry', limit: 1000 });
    assert.deepEqual(restored.records, durable.records); assert.equal(observed.length, modelCount);
  } finally { await cold.dispose(); }
});

test('W5 0533 actual automation Gateway Always-On rerun crosses real AgentLoop tool callback and original report store', async () => {
  const home = await directory('gateway-ao-loop-'); const projectRoot = join(home, 'project'); await mkdir(projectRoot);
  await writeFile(join(projectRoot, 'original.txt'), 'original unchanged');
  await mkdir(join(home, 'projects', 'w5-original'), { recursive: true }); await writeFile(join(home, 'projects', 'w5-original', '.cwd'), projectRoot);
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: projectRoot });
  const workspace = join(paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  const cycleStore = new WorkCycleStore(paths); await cycleStore.create({ runId: 'seed', projectKey: projectRoot,
    strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'original-cycle', new Date());
  await new DiscoveryStateStore(paths).setActiveWorkCycleId('original-cycle', new Date());
  const plans = new DiscoveryPlanStore(paths); const planFilePath = await plans.writePlanMarkdown('original-plan', '# Original local plan\nReturn a local result and report.');
  await plans.upsert({ id: 'original-plan', title: 'Original local plan', createdAt: new Date().toISOString(), status: 'ready',
    summary: 'Original local plan', rationale: 'Composition proof', dedupeKey: 'original-local', sourceRunId: 'seed', planFilePath });
  const config = defaultAlwaysOnConfig(); config.projects[projectRoot] = { enabled: true };
  const configPath = join(home, 'pilotdeck.yaml');
  await put(configPath, { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' }, alwaysOn: config,
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: { capabilities: {
      supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 } } } } } } });
  const observed: any[] = []; let reportCalls = 0;
  const model = { providerId: 'test', getCapabilities: () => ({ supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 }),
    getMultimodal: () => ({}), getProviderProtocol: () => 'openai' as const, getProviderBaseUrl: () => 'http://127.0.0.1:1',
    async complete() { throw Error('Unexpected complete'); }, async *stream(request: any) {
      observed.push(request); const text = JSON.stringify(request.messages);
      yield { type: 'message_start', role: 'assistant' };
      if (text.includes('always_on_report') && !text.includes('Work report saved at')) {
        assert.ok(request.tools.some((tool: any) => tool.name === 'always_on_report')); reportCalls++;
        const toolCall = { id: 'w5-original-report', name: 'always_on_report', input: { content: '# Local original report\n\n## Notes\nOriginal plan completed locally.' } };
        yield { type: 'tool_call_start', id: toolCall.id, name: toolCall.name }; yield { type: 'tool_call_end', toolCall };
        yield { type: 'message_end', finishReason: 'tool_call' };
      } else { yield { type: 'text_delta', text: 'Original local execution completed.' }; yield { type: 'message_end', finishReason: 'stop' }; }
    } };
  const overrides = new SessionConfigOverrides();
  const automation = new ProjectAutomationBundle({ pilotHome: home, config: { alwaysOn: config }, sessionOverrides: overrides });
  const local = createLocalGateway({ projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot,
    ...automation.getInitialGatewayOptions(), permissionMode: 'bypassPermissions',
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }),
    __testModelInvocationProviderFactory: () => [model] as never });
  try {
    await local.ready; automation.attach({ agentGateway: local.gateway, isProjectBusy: local.isProjectBusy, updateSubsystems: local.updateSubsystems });
    await automation.start();
    const result = await local.gateway.alwaysOnRerunPlan({ projectKey: projectRoot, planId: 'original-plan' });
    assert.equal(result.error, undefined, JSON.stringify(result)); assert.ok(result.runId);
    const original = await new DiscoveryPlanStore(paths).getRecord('original-plan'); assert.equal(original?.status, 'completed');
    assert.equal(original?.workCycleId, 'original-cycle'); assert.equal(reportCalls, 1);
    assert.deepEqual((await new WorkCycleStore(paths).getRecord('original-cycle'))?.planIds, ['original-plan']);
    const history = (await readFile(paths.runHistoryFile, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(history.length, 1); assert.equal(history[0].runId, result.runId); assert.equal(history[0].outcome, 'executed');
    assert.match(await readFile(join(paths.reportsDir, result.runId + '.md'), 'utf8'), /Original plan completed locally/);
    assert.equal(overrides.get(DiscoveryFire.deriveExecutionSessionKey(projectRoot, result.runId)), undefined);
    assert.equal(overrides.get(DiscoveryFire.deriveReportSessionKey(projectRoot, result.runId)), undefined);
    assert.equal(existsSync(paths.discoveryLockFile), false); assert.equal(await readFile(join(projectRoot, 'original.txt'), 'utf8'), 'original unchanged');
    const before = observed.length; await new DiscoveryStateStore(paths).read(new Date()); await plans.readIndex(); assert.equal(observed.length, before);
  } finally { try { await automation.stop(); } finally { await local.dispose(); } }
});

test('W5 0533 actual local Gateway Cron scheduler runs real stdio AgentLoop and persists original child run once', async () => {
  const home = await directory('gateway-cron-loop-'); const projectRoot = join(home, 'project'); await mkdir(projectRoot);
  await mkdir(join(home, 'projects', 'w5-original'), { recursive: true });
  await writeFile(join(home, 'projects', 'w5-original', '.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml'); const observed: any[] = [];
  await put(configPath, { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: { capabilities: {
      supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 } } } } } },
    cron: { enabled: true, timezone: 'UTC', maxConcurrentRuns: 1, runTimeoutMinutes: 1 } });
  const model = { providerId: 'test', getCapabilities: () => ({ supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 }),
    getMultimodal: () => ({}), getProviderProtocol: () => 'openai' as const, getProviderBaseUrl: () => 'http://127.0.0.1:1',
    async complete() { throw Error('Unexpected complete'); }, async *stream(request: any) {
      observed.push(request); const text = JSON.stringify(request.messages);
      yield { type: 'message_start', role: 'assistant' };
      yield { type: 'text_delta', text: text.includes('w5-original-cron-instruction') ? 'w5-original-cron-result' : '{"title":"Local Cron"}' };
      yield { type: 'message_end', finishReason: 'stop' };
    } };
  const options = { projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot, permissionMode: 'bypassPermissions' as const,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }),
    __testModelInvocationProviderFactory: () => [model] as never };
  const boot = () => {
    const automation = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() } });
    const local = createLocalGateway({ ...options, ...automation.getInitialGatewayOptions() });
    return { local, automation, async start() { await local.ready; automation.attach({ agentGateway: local.gateway,
      isProjectBusy: local.isProjectBusy, updateSubsystems: local.updateSubsystems }); await automation.start(); },
      async dispose() { try { await automation.stop(); } finally { await local.dispose(); } } };
  };
  const first = boot(); const local = first.local; let originalTaskId = '', childTaskId = '', completedRun: any;
  try {
    await first.start();
    const original = await local.gateway.cronCreate({ projectKey: projectRoot, sessionKey: 'local:origin', channelKey: 'local',
      message: 'w5-original-cron-instruction', schedule: { type: 'once', runAt: new Date(Date.now() + 3600000).toISOString() } });
    originalTaskId = original.task.taskId;
    const immediate = await local.gateway.cronRunNow({ projectKey: projectRoot, taskId: originalTaskId });
    assert.equal(immediate.started, true); childTaskId = immediate.taskId!; assert.notEqual(childTaskId, originalTaskId);
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) {
      const listed = await local.gateway.cronList({ projectKey: projectRoot, includeHistory: true });
      completedRun = listed.recentRuns?.find(run => run.taskId === childTaskId);
      if (completedRun) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(completedRun?.outcome, 'completed', JSON.stringify(completedRun));
    assert.equal(completedRun.sessionKey, 'cron:' + childTaskId);
    const listed = await local.gateway.cronList({ projectKey: projectRoot, includeHistory: true });
    assert.equal(listed.tasks.find(task => task.taskId === originalTaskId)?.status, 'scheduled');
    assert.equal(listed.recentRuns?.filter(run => run.taskId === childTaskId).length, 1);
    assert.equal(observed.filter(request => JSON.stringify(request.messages).includes('w5-original-cron-instruction')).length, 1);
  } finally { await first.dispose(); }
  const second = boot(); const cold = second.local;
  try {
    await second.start(); const listed = await cold.gateway.cronList({ projectKey: projectRoot, includeHistory: true });
    assert.equal(listed.tasks.find(task => task.taskId === originalTaskId)?.status, 'scheduled');
    const original = listed.recentRuns?.filter(run => run.taskId === childTaskId); assert.equal(original?.length, 1);
    assert.equal(original![0].runId, completedRun.runId); assert.equal(original![0].outcome, 'completed');
    assert.equal(observed.filter(request => JSON.stringify(request.messages).includes('w5-original-cron-instruction')).length, 1);
  } finally { await second.dispose(); }
});

test('W5 0533 native task tools fence original session and cancellation wait never stops borrowed child', async () => {
  const home = await directory('native-task-tools-'); let settle!: (value: any) => void, starts = 0;
  const exit = new Promise<any>(resolve => { settle = resolve; }); const signals: string[] = [];
  const runtime = new BackgroundTaskRuntime({ projectId: home, shell: { async start(input) {
    starts++; input.onStdout?.(Buffer.from('original-output'));
    return { exit, terminate(signal) { signals.push(signal); settle({ exitCode: null, exitSignal: signal }); } };
  } } });
  const context = { sessionId: 'original-session', turnId: 'original-turn', cwd: home, env: { W5_LOCAL: '1' } } as any;
  const foreign = { ...context, sessionId: 'foreign-session' };
  try {
    const created = await createTaskCreateTool(runtime).execute({ command: 'injected-local', agentId: 'original-agent' }, context);
    const taskId = created.data!.taskId; assert.equal(starts, 1);
    assert.equal((await createTaskListTool(runtime).execute({}, context)).data!.tasks.length, 1);
    assert.deepEqual((await createTaskListTool(runtime).execute({}, foreign)).data!.tasks, []);
    for (const tool of [createTaskOutputTool(runtime), createTaskWaitTool(runtime), createTaskStopTool(runtime)]) {
      await assert.rejects(tool.execute({ taskId }, foreign), error => (error as any).code === 'invalid_tool_input');
    }
    assert.deepEqual(signals, []); assert.equal(runtime.get(taskId)?.status, 'running');
    const output = await createTaskOutputTool(runtime).execute({ taskId, offset: 9, maxBytes: 6 }, context);
    assert.equal(output.data!.content, 'output'); assert.equal(output.data!.nextOffset, 15);
    const controller = new AbortController(); const waiting = createTaskWaitTool(runtime).execute({ taskId, timeoutMs: 100 }, { ...context, abortSignal: controller.signal });
    const aborted = assert.rejects(waiting, error => (error as any).code === 'tool_aborted'); controller.abort(); await aborted;
    assert.deepEqual(signals, []); assert.equal(runtime.get(taskId)?.status, 'running');
    const stopped = await createTaskStopTool(runtime).execute({ taskId, graceMs: 20 }, context);
    assert.equal(stopped.data!.status, 'cancelled'); assert.deepEqual(signals, ['SIGTERM']);
    await createTaskStopTool(runtime).execute({ taskId }, context); assert.deepEqual(signals, ['SIGTERM']);
    const final = await createTaskWaitTool(runtime).execute({ taskId, offset: 15, timeoutMs: 1 }, context);
    assert.equal(final.data!.outcome, 'completed'); assert.equal(final.data!.status, 'cancelled'); assert.equal(final.data!.content, '');
    await assert.rejects(createTaskCreateTool().execute({ command: 'never' }, context), error => (error as any).code === 'unsupported_tool');
    assert.equal(starts, 1);
  } finally { settle({ exitCode: null, exitSignal: 'SIGTERM' }); await runtime.dispose(); }
});

test('W5 0533 native execution world task completes real child and cold project snapshot without replay', async () => {
  const home = await directory('native-world-task-'); const projectRoot = join(home, 'original-project'); await mkdir(projectRoot);
  const sink = new RuntimeEntityStore(); const completions: any[] = [];
  const world = createNodeExecutionWorldBundle({ projectRoot, projectId: projectRoot, sandboxMode: 'danger-full-access',
    entityObservationSink: sink, onBackgroundTaskCompletion: event => { completions.push(event); } });
  let taskId = '';
  try {
    const started = await world.backgroundTasks.start({ command: JSON.stringify(process.execPath) + ' -e "process.stdout.write(\'w5-native-original\\n\')"',
      cwd: projectRoot, sessionId: 'original-session', agentId: 'original-agent' }); taskId = started.taskId;
    const completed = await world.backgroundTasks.wait(taskId); assert.equal(completed?.task.status, 'completed'); assert.equal(completed?.task.exitCode, 0);
    assert.equal(completions.length, 1); assert.equal(world.backgroundTasks.get(taskId)?.sessionId, 'original-session');
    assert.equal(world.backgroundTasks.getOutput(taskId, 0).content, 'w5-native-original\n');
    assert.equal(world.backgroundTasks.list({ agentId: 'original-agent' }).length, 1);
    assert.equal(world.backgroundTasks.list({ agentId: 'foreign-agent' }).length, 0);
    const disposal = world.dispose(); assert.equal(world.dispose(), disposal); await disposal;
    assert.throws(() => world.backgroundTasks.get(taskId), /closed/);
    await assert.rejects(world.backgroundTasks.start({ command: 'never-run', cwd: projectRoot }), /closed/);
  } finally { await world.dispose(); }
  const snapshotPath = join(projectRoot, '.pilotdeck', 'background-tasks', 'state.json');
  const original = await readFile(snapshotPath, 'utf8'); const persisted = JSON.parse(original);
  assert.equal(persisted.version, 1); assert.equal(persisted.tasks.length, 1); assert.equal(persisted.tasks[0].task.taskId, taskId);
  assert.equal(persisted.tasks[0].task.status, 'completed');
  const cold = createNodeExecutionWorldBundle({ projectRoot, projectId: projectRoot, sandboxMode: 'danger-full-access',
    onBackgroundTaskCompletion() { assert.fail('Cold completed task cannot emit live completion or spawn'); } });
  try {
    assert.equal(cold.backgroundTasks.get(taskId)?.status, 'completed');
    assert.equal(cold.backgroundTasks.getOutput(taskId, 0).content, 'w5-native-original\n');
    assert.equal((await cold.backgroundTasks.wait(taskId))?.outcome, 'completed');
    assert.equal(cold.backgroundTasks.list().length, 1); assert.equal(await readFile(snapshotPath, 'utf8'), original);
  } finally { await cold.dispose(); }
  assert.equal(await readFile(snapshotPath, 'utf8'), original); assert.equal(completions.length, 1);
});

test('W5 0533 goal and todo pending commit remains invisible and failed original releases only its queued successor', async () => {
  for (const domain of ['goal', 'todo'] as const) {
    const sessionId = 'pending-' + domain; const turnId = 'original-turn';
    const events = new InMemorySessionEventStore(); await events.append(sessionId, turnId, { type: 'turn_started' });
    const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
    const transcript = new InMemoryTranscriptWriter({ eventStore: events });
    const record = transcript.recordSessionEvent.bind(transcript); const failure = new Error('original pending commit refused');
    let release!: () => void, entered!: () => void, writes = 0;
    const gate = new Promise<void>(resolve => { release = resolve; }); const ready = new Promise<void>(resolve => { entered = resolve; });
    transcript.recordSessionEvent = async (...args) => {
      writes++; if (writes === 1) { entered(); await gate; throw failure; } return record(...args);
    };
    const sink = new RuntimeEntityStore(); const observation = new RuntimeObservation({ projectId: '/pending', sessionId }, sink);
    const goalRuntime = createNativeGoalRuntime({ sessionId, transcript, projections, observation });
    const todoRuntime = createNativePlanTodoRuntime({ sessionId, transcript, projections, observation });
    const goal = goalRuntime.forSession(sessionId); const todo = todoRuntime.forSession(sessionId);
    const snapshot = () => structuredClone(domain === 'goal' ? goal.getSnapshot() : todo.getSnapshot());
    const before = snapshot();
    const mutate = (value: string) => domain === 'goal' ? goal.create(value, { turnId }) : todo.markPlanApproved(value, { turnId });
    const original = mutate('rejected-original'); const rejected = assert.rejects(original, error => error === failure);
    await ready; const successor = mutate('confirmed-successor'); let settled = false; void successor.then(() => { settled = true; });
    try {
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(writes, 1); assert.equal(settled, false); assert.deepEqual(snapshot(), before);
      assert.deepEqual(sink.query({ projectId: '/pending', sessionId }).records, []);
      assert.equal(goalRuntime.forSession(sessionId), goal); assert.equal(todoRuntime.forSession(sessionId), todo);
      assert.throws(() => goalRuntime.forSession('foreign'), /belongs/); assert.throws(() => todoRuntime.forSession('foreign'), /belongs/);
      release(); await rejected; await successor;
      assert.equal(writes, 2);
      if (domain === 'goal') { assert.equal(goal.getSnapshot().goal?.objective, 'confirmed-successor'); assert.equal(goal.getSnapshot().revision, 1); }
      else assert.equal(todo.getSnapshot().approvedPlan, 'confirmed-successor');
      const committed = (await events.read()).entries.filter(entry => entry.type !== 'turn_started'); assert.equal(committed.length, 1);
      assert.equal(committed[0].sessionId, sessionId); assert.equal(committed[0].turnId, turnId);
      assert.equal(JSON.stringify(committed).includes('rejected-original'), false);
      const observed = sink.query({ projectId: '/pending', sessionId }).records; assert.equal(observed.length, 1);
      assert.equal(observed[0].correlation?.turnId, turnId); snapshot(); assert.equal(writes, 2);
      assert.deepEqual(sink.query({ projectId: '/pending', sessionId }).records, observed);
    } finally { release(); await rejected; await successor; projections.dispose(); }
  }
});

test('W5 0503 native cron run-now stop and delete preserve original task and exact run ownership', async () => {
  const home = await directory('native-controls-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const overrides = new SessionConfigOverrides();
  let serial = 0, release!: () => void, entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const began = new Promise<void>(resolve => { entered = resolve; });
  const aborts: unknown[] = [], closes: string[] = [];
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey,
    sessionOverrides: overrides, now: () => now, uuid: () => `native-${++serial}`, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    assert.equal(input.runId, 'native-3'); entered(); await gate;
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
  }, async abortTurn(input) { aborts.push(input); release(); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    const original = await runtime.createTask({ projectKey, message: 'Original', schedule: { type: 'delay', amount: 1, unit: 'hour' } });
    assert.deepEqual(await runtime.runTaskNow({ taskId: 'missing' }), { started: false, reason: 'not_found' });
    const immediate = await runtime.runTaskNow({ taskId: original.task.taskId });
    assert.deepEqual(immediate, { started: true, taskId: 'native-2' });
    assert.equal((await new CronTaskStore(paths).getTask('native-1'))?.nextRunAt, original.task.nextRunAt);
    await runtime.runTickOnce(); await began;
    assert.deepEqual(await runtime.stopTask({ taskId: 'native-1', runId: 'not-this-run' }),
      { stopped: false, taskId: 'native-1', runId: 'not-this-run' });
    const stopped = await runtime.stopTask({ taskId: 'native-2', runId: 'native-3' });
    assert.equal(stopped.stopped, true); assert.equal(stopped.deletedOneTimeTask, true);
    assert.equal(aborts.length, 1); assert.equal((aborts[0] as any).runId, 'native-3');
    assert.equal(overrides.get('cron:native-2'), undefined);
    assert.equal((await new CronTaskStore(paths).listRuns())[0]?.outcome, 'stopped');
    assert.deepEqual(await runtime.deleteTask({ taskId: 'native-1', stopRunning: true }), { deleted: true, stoppedRunId: undefined });
    assert.deepEqual(await runtime.deleteTask({ taskId: 'native-1' }), { deleted: false, stoppedRunId: undefined });
    assert.equal(overrides.get('cron:native-1'), undefined);
    assert.ok(closes.includes('cron:native-1')); assert.ok(closes.includes('cron:native-2'));
    assert.deepEqual((await runtime.listTasks({})).tasks, []);
  } finally { release(); await runtime.stop(); }
});

test('W5 0503 cron failed durable admission releases session override and preserves original error', async () => {
  const home = await directory('admission-fail-'); const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const original = new Error('injected selected-store write failed');
  store.putTask = async () => { throw original; };
  const overrides = new SessionConfigOverrides(); const closes: string[] = [];
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => now, uuid: () => 'failed-admission', sessionOverrides: overrides, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() { assert.fail('No admitted task'); }, async abortTurn() {},
    async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    await assert.rejects(runtime.createTask({ projectKey, message: 'Fail', schedule: { type: 'delay', amount: 1, unit: 'hour' } }), error => error === original);
    assert.equal(overrides.get('cron:failed-admission'), undefined);
    assert.deepEqual(closes, ['cron:failed-admission']); assert.deepEqual(await store.listTasks(), []);
  } finally { await runtime.stop(); }
});

test('W5 0503 cron failed terminal append leaves claim unknown on recovery without replay', async () => {
  const home = await directory('terminal-fail-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths);
  await store.putTask(task(projectKey));
  const failure = new Error('injected terminal append failure'); const originalAppend = store.appendRun.bind(store);
  store.appendRun = async () => { throw failure; };
  let submissions = 0, releases = 0; const active = new Map<string, any>();
  const fire = new CronFire({ gateway: { async *submitTurn() {
    submissions++; yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() {}, async closeSession() {} }, store, now: () => now,
    registerActiveRun: run => { active.set(run.runId, run); }, unregisterActiveRun: id => { const run = active.get(id); active.delete(id); return run; },
    getActiveRun: id => active.get(id), runTimeoutMs: 1000, defaultTimezone: 'UTC', releaseTaskSession: async () => { releases++; } });
  await assert.rejects(fire.runTask(task(projectKey), 'uncommitted-run'), error => error === failure);
  assert.equal(active.size, 0); assert.equal(releases, 0); assert.equal(submissions, 1);
  assert.equal((await new CronTaskStore(paths).getTask('task'))?.status, 'running');
  assert.deepEqual(await store.listRuns(), []);
  store.appendRun = originalAppend;
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() { submissions++; assert.fail('Recovery must not replay original effect'); }, async abortTurn() {}, async closeSession() {} });
  try {
    await runtime.start(); await runtime.runTickOnce();
    assert.equal((await new CronTaskStore(paths).getTask('task'))?.status, 'result_unknown');
    const history = await new CronTaskStore(paths).listRuns(); assert.equal(history.length, 1);
    assert.equal(history[0].runId, 'uncommitted-run'); assert.equal(history[0].outcome, 'result_unknown');
    assert.equal(submissions, 1); assert.equal(releases, 0);
  } finally { await runtime.stop(); }
});

test('W5 0735 Cron awaits admitted event append and event persistence refusal records original unknown without replay', async () => {
  for (const rejectAppend of [false, true]) {
    const home = await directory('cron-event-write-'); const projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths); await store.putTask(task(projectKey));
    let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; }); const originalAppend = store.appendRunEvent.bind(store);
    const original = new Error('original cron event append failure'); let appends = 0, callbacks = 0, submissions = 0, releases = 0;
    store.appendRunEvent = async (runId, event) => { appends++; entered(); await gate; if (rejectAppend) throw original; await originalAppend(runId, event); };
    const active = new Map<string, any>(); const deliveries: any[] = [];
    const fire = new CronFire({ store, gateway: { async *submitTurn() { submissions++; yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
      async abortTurn() {}, async closeSession() {} }, now: () => now, runTimeoutMs: 1000, defaultTimezone: 'UTC',
      registerActiveRun: run => { active.set(run.runId, run); }, unregisterActiveRun: id => { const run = active.get(id); active.delete(id); return run; }, getActiveRun: id => active.get(id),
      releaseTaskSession: async () => { releases++; }, onTurnEvent() { callbacks++; }, onResultDelivery(value) { deliveries.push(value); } });
    const pending = fire.runTask(task(projectKey), 'event-parent');
    try {
      await began; fire.stopAccepting(); let drained = false; const drain = fire.drain().then(() => { drained = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false); assert.equal(callbacks, 0);
      assert.deepEqual(await store.listRuns(), []); assert.equal((await store.getTask('task'))?.status, 'running');
      release(); await pending; await drain; assert.equal(drained, true);
      assert.equal(appends, 1); assert.equal(submissions, 1); assert.equal(active.size, 0);
      const history = await new CronTaskStore(paths).listRuns(); assert.equal(history.length, 1); assert.equal(history[0].runId, 'event-parent');
      assert.equal(history[0].outcome, rejectAppend ? 'result_unknown' : 'completed');
      assert.equal(history[0].error?.message, rejectAppend ? original.message : undefined); assert.equal(deliveries.length, 1);
      assert.equal(callbacks, rejectAppend ? 0 : 1); assert.equal(releases, rejectAppend ? 0 : 1);
      assert.equal((await new CronTaskStore(paths).getTask('task'))?.status, rejectAppend ? 'result_unknown' : undefined);
      if (rejectAppend) {
        const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now, skipToolCreation: true });
        runtime.bindAgentGateway({ async *submitTurn() { submissions++; assert.fail('Unknown event-write result must not replay'); }, async abortTurn() {}, async closeSession() {} });
        try { await runtime.start(); await runtime.runTickOnce(); assert.equal(submissions, 1); assert.equal((await store.listRuns()).length, 1); }
        finally { await runtime.stop(); }
      }
    } finally { release(); await Promise.allSettled([pending]); await fire.drain(); }
  }
});

test('W5 0503 cron rename failure preserves original bytes cleans temp and permits next mutation', async () => {
  const home = await directory('rename-fail-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths);
  await store.putTask(task(projectKey)); const originalBytes = await readFile(paths.tasksFile);
  const originalRename = fs.promises.rename; let injected = 0;
  const failure = Object.assign(new Error('injected rename I/O failure'), { code: 'EIO' });
  fs.promises.rename = (async (from: any, to: any) => {
    if (String(to) === paths.tasksFile) { injected++; throw failure; }
    return originalRename(from, to);
  }) as typeof originalRename;
  syncBuiltinESMExports();
  try {
    await assert.rejects(store.updateTask('task', current => ({ ...current, message: 'Uncommitted' })), error => error === failure);
  } finally { fs.promises.rename = originalRename; syncBuiltinESMExports(); }
  assert.equal(injected, 1); assert.ok((await readFile(paths.tasksFile)).equals(originalBytes));
  assert.deepEqual((await readdir(dirname(paths.tasksFile))).filter(name => name.endsWith('.tmp')), []);
  await store.updateTask('task', current => ({ ...current, message: 'Next confirmed mutation' }));
  assert.equal((await new CronTaskStore(paths).getTask('task'))?.message, 'Next confirmed mutation');
});

test('W5 0503 Always-On leases isolate writer scope and expire before scheduler admission', () => {
  let clock = now;
  const leases = new ChannelLeaseRegistry(() => clock);
  const first = { projectKey: '/one', channelKey: 'web', writerId: 'writer', sessionKey: 'session', agentBusy: false };
  leases.set(first); leases.set({ ...first, projectKey: '/two' }); leases.set({ ...first, writerId: 'other' });
  leases.markBusy(first); assert.equal(leases.listFresh({ projectKey: '/one', staleSeconds: 30 })[0]?.agentBusy, true);
  clock = new Date(now.getTime() + 31_000);
  assert.deepEqual(leases.listFresh({ projectKey: '/one', staleSeconds: 30 }), []);
  leases.markIdle(first);
  const fresh = leases.listFresh({ projectKey: '/one', staleSeconds: 30 });
  assert.equal(fresh.length, 1); assert.equal(fresh[0].agentBusy, false); assert.equal(fresh[0].lastUserMsgAt, clock.toISOString());
  leases.remove(first); assert.equal(leases.list().length, 2);
  leases.removeByWriter('writer'); assert.deepEqual(leases.list().map(lease => lease.writerId), ['other']);
});

test('W5 0503 native Always-On apply claims before effect fences abort and retains unknown cycle', async () => {
  const home = await directory('apply-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const workspace = join(paths.snapshotsDir, 'apply');
  await mkdir(workspace, { recursive: true }); await writeFile(join(projectKey, 'local.txt'), 'before\n');
  await writeFile(join(workspace, 'local.txt'), 'after\n');
  await new WorkCycleStore(paths).create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'apply-cycle', now);
  const overrides = new SessionConfigOverrides(); const closes: string[] = [], aborts: string[] = [];
  let began!: () => void, release!: () => void, submits = 0;
  const entered = new Promise<void>(resolve => { began = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'apply-parent', sessionOverrides: overrides, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits++; assert.equal(input.runId, 'apply-parent.apply');
    assert.equal((await new WorkCycleStore(paths).getRecord('apply-cycle'))?.status, 'result_unknown');
    assert.equal(JSON.parse(await readFile(paths.discoveryLockFile, 'utf8')).runId, 'apply-parent');
    assert.equal(overrides.get(input.sessionKey)?.cwd, projectKey); began(); await gate;
  }, async abortTurn(input) { aborts.push(input.runId!); release(); }, async closeSession(input) { closes.push(input.sessionKey); } });
  const input = { projectKey, workCycleId: 'apply-cycle', projectName: 'Local fixture' };
  const pending = runtime.applyCycle(input);
  try {
    await entered; const sessionKey = DiscoveryFire.deriveApplySessionKey(projectKey, 'apply-parent');
    const aborted = await runtime.abortRun({ projectKey, sessionKey });
    assert.equal(aborted.runId, 'apply-parent'); assert.equal(aborted.aborted, true);
    const result = await pending; assert.equal(result.error?.code, 'result_unknown');
    assert.deepEqual(aborts, ['apply-parent.apply']); assert.deepEqual(closes, [sessionKey]);
    assert.equal(overrides.get(sessionKey), undefined); assert.equal(existsSync(paths.discoveryLockFile), false);
    assert.equal((await new WorkCycleStore(paths).getRecord('apply-cycle'))?.status, 'result_unknown');
    assert.equal((await runtime.applyCycle(input)).error?.code, 'result_unknown'); assert.equal(submits, 1);
    assert.equal(await readFile(join(projectKey, 'local.txt'), 'utf8'), 'before\n'); assert.equal(existsSync(workspace), true);
  } finally { release(); await pending; await runtime.stop(); }
});

test('W5 0503 Always-On discovery no-plan and unknown outcomes persist exact history and clear contexts', async () => {
  for (const terminal of [true, false]) {
    const home = await directory('discovery-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const runContexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides(); const closes: string[] = [];
    const fire = new DiscoveryFire({ ...storage, config: defaultAlwaysOnConfig(), projectKey, runContexts,
      workspaceRegistry: { prepare() { assert.fail('No plan must not prepare a workspace'); } } as never,
      sessionOverrides: overrides, now: () => now, uuid: () => 'event',
      sessionCatalog: { async list() { return []; } } as never,
      gateway: { async *submitTurn(input) {
        assert.equal(input.runId, 'discovery-parent.discovery'); assert.equal(runContexts.get(input.sessionKey)?.kind, 'discovery');
        assert.equal(overrides.get(input.sessionKey)?.cwd, projectKey);
        if (terminal) yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } } });
    const result = await fire.run({ runId: 'discovery-parent', startedAt: now });
    assert.equal(result.outcome, terminal ? 'no_plan' : 'result_unknown');
    const state = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(state.lastRunId, 'discovery-parent'); assert.equal(state.lastFireOutcome, result.outcome);
    assert.equal(!!state.dormant, terminal);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'discovery-parent'); assert.equal(history[0].outcome, result.outcome);
    assert.equal(closes.length, 1); assert.equal(overrides.get(closes[0]), undefined); assert.deepEqual(runContexts.list(), []);
  }
});

test('W5 0503 Always-On scheduler locks before fire and releases failed lock without second dispatch', async () => {
  const home = await directory('scheduler-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const stateStore = new DiscoveryStateStore(paths); const leases = new ChannelLeaseRegistry(() => now);
  let entered!: () => void, release!: () => void, calls = 0;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const deps = { config, projectKey, paths, stateStore, cycleStore: new WorkCycleStore(paths), leases,
    uuid: () => 'locked-run', now: () => now, logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
    fire: { async run() {
      calls++; assert.equal(JSON.parse(await readFile(paths.discoveryLockFile, 'utf8')).runId, 'locked-run');
      assert.equal((await new DiscoveryStateStore(paths).read(now)).lastRunId, 'locked-run');
      assert.equal((await stateStore.read(now)).todayRunCount, 1); entered(); await gate; throw new Error('injected fire failure');
    } } as never };
  const first = new DiscoveryScheduler(deps); const second = new DiscoveryScheduler(deps);
  const pending = first.runTickOnce();
  try {
    await began;
    assert.deepEqual(await second.runTickOnce(), { outcome: 'blocked', reason: 'lock_busy' });
    release(); await assert.rejects(pending, /injected fire failure/);
    assert.equal(existsSync(paths.discoveryLockFile), false); assert.equal(calls, 1);
    await first.stop(); assert.deepEqual(await first.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
  } finally { release(); await pending.catch(() => undefined); await first.stop(); await second.stop(); }
});

test('W5 0503 Always-On watcher coalesces signals and releases exact injected handle on stop', async () => {
  const projectRoot = await directory('watcher-'); let signals = 0, closed = 0, opens = 0;
  let callback!: (event: string, file: string) => void;
  const watcher = new SignalWatcher({ projectRoot, ignoreGlobs: ['**/node_modules/**'], debounceMs: 10,
    baselineAt: now, onSignal() { signals++; }, watchFn: ((_path: unknown, _options: unknown, cb: typeof callback) => {
      opens++; callback = cb; return { on() { return this; }, close() { closed++; } };
    }) as never });
  try {
    watcher.start(); watcher.start(); assert.equal(opens, 1);
    callback('change', join(projectRoot, 'node_modules', 'ignore.ts'));
    await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(signals, 0);
    callback('change', join(projectRoot, 'one.ts')); callback('change', join(projectRoot, 'two.ts'));
    await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(signals, 1);
    callback('change', join(projectRoot, 'late.ts')); watcher.stop(); watcher.stop();
    callback('change', join(projectRoot, 'after.ts'));
    await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(signals, 1); assert.equal(closed, 1);
    watcher.start(); assert.equal(opens, 1);
  } finally { watcher.stop(); }
});

test('W5 0503 Always-On discovery and workspace tools persist one result under exact context', async () => {
  const home = await directory('ao-tools-'); const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const runContexts = new AlwaysOnRunContextRegistry();
  const planContext = { kind: 'discovery' as const, sessionKey: 'discovery-session', runId: 'tool-parent', projectKey,
    paths, startedAt: now, planStore: new DiscoveryPlanStore(paths), planCallCount: 0 };
  runContexts.register(planContext);
  const planTool = createAlwaysOnDiscoveryPlanTool({ runContexts, now: () => now });
  const content = `# Local plan\n> Always-On Discovery Plan\n> id: tool-plan\n> sourceRunId: tool-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: local-tools\n\n## Summary\nA focused local change.\n\n## Rationale\nThe local condition requires it.\n\n## Context Signals\n- A local signal exists.\n\n## Proposed Change\nUpdate the local fixture.\n\n## Execution Steps\n1. Update the local fixture.\n\n## Verification\n- Run the focused assertion.\n`;
  const input = { title: 'Local plan', summary: 'Focused', rationale: 'Local', dedupeKey: 'local-tools', content };
  await assert.rejects(planTool.execute(input, { sessionId: 'wrong' } as never), /outside/);
  const result = await planTool.execute(input, { sessionId: 'discovery-session' } as never);
  assert.equal((result.data as any).planId, 'tool-plan');
  assert.equal((await new DiscoveryPlanStore(paths).getRecord('tool-plan'))?.sourceRunId, 'tool-parent');
  assert.equal(await readFile(join(paths.projectDir, (result.data as any).planFilePath), 'utf8'), content);
  await assert.rejects(planTool.execute(input, { sessionId: 'discovery-session' } as never), /plan_quota_exhausted/);
  assert.equal((await new DiscoveryPlanStore(paths).readIndex()).plans.length, 1);
  let prepares = 0;
  const handle = { runId: 'tool-parent', projectKey, strategy: 'snapshot-copy', cwd: join(home, 'workspace'), metadata: {} };
  runContexts.register({ kind: 'workspace', sessionKey: 'workspace-session', runId: 'tool-parent', planTitle: 'Local plan',
    projectKey, paths, workspaceRegistry: { async prepare(input: any) {
      prepares++; assert.equal(input.runId, 'tool-parent'); assert.equal(input.projectRoot, projectKey); return { handle, provider: {} };
    } } as never, stateStore: new DiscoveryStateStore(paths), cycleStore: new WorkCycleStore(paths), now: () => now });
  const workspaceTool = createAlwaysOnWorkspaceTool({ runContexts });
  await assert.rejects(workspaceTool.execute({ strategy: 'auto' }, { sessionId: 'wrong' } as never), /outside/);
  assert.equal((await workspaceTool.execute({ strategy: 'auto' }, { sessionId: 'workspace-session' } as never)).data?.cwd, handle.cwd);
  await assert.rejects(workspaceTool.execute({ strategy: 'auto' }, { sessionId: 'workspace-session' } as never), /workspace_already_prepared/);
  assert.equal(prepares, 1);
  runContexts.unregister('discovery-session'); runContexts.unregister('workspace-session'); assert.deepEqual(runContexts.list(), []);
});

test('W5 0503 cron interrupted restart is unknown without redispatch or duplicate recovery history', async () => {
  const home = await directory('recover-');
  const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const store = new CronTaskStore(paths);
  await store.putTask(task(projectKey, { status: 'running', lastRunId: 'original-run' }));
  let submissions = 0;
  for (let generation = 0; generation < 2; generation++) {
    const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey,
      now: () => now, skipToolCreation: true });
    runtime.bindAgentGateway({ async *submitTurn() { submissions++; }, async abortTurn() {}, async closeSession() {} });
    try {
      await runtime.start();
      await runtime.runTickOnce();
      assert.equal((await new CronTaskStore(paths).getTask('task'))?.status, 'result_unknown');
      const history = await store.listRuns();
      assert.equal(history.length, 1);
      assert.equal(history[0].runId, 'original-run');
      assert.equal(history[0].outcome, 'result_unknown');
      assert.equal(history[0].error?.code, 'cron_run_interrupted');
      assert.deepEqual(await runtime.runTaskNow({ taskId: 'task' }),
        { started: false, reason: 'already_running', taskId: 'task' });
    } finally { await runtime.stop(); }
  }
  assert.equal(submissions, 0);
});

test('W5 0633 native cron startup and scheduler refuse original unknown persisted status without Gateway effects', async () => {
  const home = await directory('cron-unknown-admission-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  await new CronTaskStore(paths).putTask(task(projectKey));
  const file = JSON.parse(await readFile(paths.tasksFile, 'utf8')); file.tasks[0].status = 'future-status';
  await writeFile(paths.tasksFile, JSON.stringify(file)); const original = await readFile(paths.tasksFile, 'utf8');
  const mtime = fs.statSync(paths.tasksFile).mtimeMs; let submits = 0; const sink = new RuntimeEntityStore();
  for (let generation = 0; generation < 2; generation++) {
    const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey,
      now: () => now, skipToolCreation: true, entityObservationSink: sink });
    runtime.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() {}, async closeSession() {} });
    try {
      await assert.rejects(runtime.start(), /status|Invalid/);
      await assert.rejects(runtime.runTickOnce(), /status|Invalid/);
      assert.equal(runtime.getActiveRunCount(), 0); assert.equal(submits, 0);
      assert.equal(await readFile(paths.tasksFile, 'utf8'), original); assert.equal(fs.statSync(paths.tasksFile).mtimeMs, mtime);
      assert.deepEqual(await new CronTaskStore(paths).listRuns(), []);
    } finally { await assert.rejects(runtime.stop(), /status|Invalid/); }
  }
  assert.deepEqual(sink.query({ projectId: projectKey, sessionId: 'cron:task' }).records, []);
});

test('W5 0503 cron shutdown waits original turn settlement and seals late admission', async () => {
  const home = await directory('drain-');
  const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  await store.putTask(task(projectKey));
  let entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const aborts: string[] = [];
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'drain-run', skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() {
    entered(); await gate;
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
  }, async abortTurn(input) { aborts.push(input.runId!); }, async closeSession() {} });
  try {
    await runtime.runTickOnce(); await began;
    let stopped = false;
    const stop = runtime.stop();
    assert.equal(runtime.stop(), stop);
    void stop.then(() => { stopped = true; });
    await Promise.resolve();
    assert.equal(stopped, false);
    await assert.rejects(runtime.createTask({ projectKey, message: 'Late', schedule: { type: 'delay', amount: 1, unit: 'minute' } }), /draining|stopped/);
    assert.deepEqual(aborts, ['drain-run']);
    release(); await stop;
    assert.equal(runtime.getActiveRunCount(), 0);
    assert.equal((await store.listRuns())[0]?.outcome, 'stopped');
  } finally { release(); await runtime.stop(); }
});

test('W5 0740 Cron public stopTask abort refusal preserves original error and shutdown drains the admitted turn', async () => {
  const home = await directory('cron-public-abort-refusal-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths); await store.putTask(task(projectKey));
  let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; }); const original = new Error('original cron abort refusal');
  const aborts: any[] = [], closes: string[] = []; let submissions = 0;
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => now, uuid: () => 'abort-refusal-run', skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() { submissions++; entered(); await gate;
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
  }, async abortTurn(input) { aborts.push(input); throw original; }, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    await runtime.runTickOnce(); await began;
    await assert.rejects(runtime.stopTask({ taskId: 'task', runId: 'abort-refusal-run' }), error => error === original);
    assert.equal(runtime.getActiveRunCount(), 1); assert.equal((await store.getTask('task'))?.status, 'running');
    assert.deepEqual(await store.listRuns(), []); assert.deepEqual(closes, []);
    const stopping = runtime.stop(); assert.equal(runtime.stop(), stopping); let settled = false;
    void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); assert.deepEqual(closes, []);
    await assert.rejects(runtime.createTask({ projectKey, message: 'late', schedule: { type: 'delay', amount: 1, unit: 'minute' } }), /draining|stopped/);
    assert.deepEqual(aborts, [{ sessionKey: 'cron:task', runId: 'abort-refusal-run' },
      { sessionKey: 'cron:task', runId: 'abort-refusal-run', reason: 'system:cron_shutdown' }]);
    release(); await stopping; assert.equal(settled, true); assert.equal(submissions, 1); assert.equal(runtime.getActiveRunCount(), 0);
    const history = await new CronTaskStore(paths).listRuns(); assert.equal(history.length, 1);
    assert.equal(history[0].runId, 'abort-refusal-run'); assert.equal(history[0].outcome, 'stopped');
    assert.equal(await store.getTask('task'), undefined); assert.deepEqual(closes, ['cron:task']);
  } finally { release(); await runtime.stop(); }
});

test('W5 0740 Cron public shutdown waits admitted event persistence before callback terminal history and session release', async () => {
  for (const rejectAppend of [false, true]) {
    const home = await directory('cron-public-event-drain-'); const projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths); await store.putTask(task(projectKey));
    let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; }); const originalAppend = store.appendRunEvent.bind(store);
    const original = new Error('original public shutdown event append refusal'); let callbacks = 0, appends = 0, submissions = 0;
    store.appendRunEvent = async (runId, event) => { appends++; entered(); await gate;
      if (rejectAppend) throw original; await originalAppend(runId, event); };
    const aborts: any[] = [], closes: string[] = [];
    const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
      now: () => now, uuid: () => 'public-event-run', skipToolCreation: true, onTurnEvent() { callbacks++; } });
    runtime.bindAgentGateway({ async *submitTurn() { submissions++;
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn(input) { aborts.push(input); }, async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      await runtime.runTickOnce(); await began; const stopping = runtime.stop(); assert.equal(runtime.stop(), stopping);
      let settled = false; void stopping.then(() => { settled = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
      assert.equal(callbacks, 0); assert.deepEqual(closes, []); assert.deepEqual(await store.listRuns(), []);
      assert.equal((await store.getTask('task'))?.status, 'running'); assert.equal(runtime.getActiveRunCount(), 1);
      assert.deepEqual(aborts, [{ sessionKey: 'cron:task', runId: 'public-event-run', reason: 'system:cron_shutdown' }]);
      release(); await stopping; assert.equal(settled, true); assert.equal(appends, 1); assert.equal(submissions, 1);
      assert.equal(callbacks, rejectAppend ? 0 : 1); assert.equal(runtime.getActiveRunCount(), 0);
      const history = await new CronTaskStore(paths).listRuns(); assert.equal(history.length, 1); assert.equal(history[0].runId, 'public-event-run');
      assert.equal(history[0].outcome, rejectAppend ? 'result_unknown' : 'completed');
      assert.equal(history[0].error?.message, rejectAppend ? original.message : undefined);
      assert.equal((await store.getTask('task'))?.status, rejectAppend ? 'result_unknown' : undefined); assert.deepEqual(closes, ['cron:task']);
    } finally { release(); await runtime.stop(); }
  }
});

test('W5 0503 cron migration rehomes original records and is repeatable without execution', async () => {
  const home = await directory('migration-');
  const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const legacy = join(paths.rootDir, 'projects', 'legacy');
  await put(join(legacy, 'tasks.json'), { schemaVersion: 1, tasks: [task(projectKey)] });
  await mkdir(join(legacy, 'runs'), { recursive: true });
  const run = { schemaVersion: 1, runId: 'migrate-run', taskId: 'task', sessionKey: 'cron:task', projectKey,
    startedAt: now.toISOString(), finishedAt: now.toISOString(), outcome: 'completed' };
  await writeFile(join(legacy, 'run-history.jsonl'), JSON.stringify(run) + '\n');
  await writeFile(join(legacy, 'runs', 'migrate-run.events.jsonl'), '{"runId":"migrate-run","event":{"type":"turn_started"}}\n');
  for (let repeat = 0; repeat < 2; repeat++) {
    await migrateCronStores({ pilotHome: home });
    const cold = new CronTaskStore(paths);
    assert.equal((await cold.listTasks()).length, 1);
    assert.equal((await cold.listTasks())[0]?.taskId, 'task');
    assert.deepEqual(JSON.parse(JSON.stringify(await cold.listRuns())), [run]);
    assert.equal((await readFile(join(paths.runsDir, 'migrate-run.events.jsonl'), 'utf8')).trim().split('\n').length, 1);
    assert.deepEqual(JSON.parse(await readFile(join(legacy, 'tasks.json'), 'utf8')).tasks, []);
  }
});

test('W5 0503 cron migration preserves future-schema store before any destructive normalization', async () => {
  const home = await directory('future-');
  const paths = resolveCronPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const original = JSON.stringify({ schemaVersion: 999, tasks: [task(paths.projectKey)], future: 'retain-me' });
  await mkdir(dirname(paths.tasksFile), { recursive: true }); await writeFile(paths.tasksFile, original);
  await migrateCronStores({ pilotHome: home }).catch(() => undefined);
  assert.equal(await readFile(paths.tasksFile, 'utf8'), original, 'Migration must not rewrite unsupported schema');
});

test('W5 0503 Always-On legacy cycle migration persists linkage once across cold instances', async () => {
  const home = await directory('ao-migrate-');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const workspace = join(home, 'workspace'); await mkdir(workspace);
  await put(paths.stateFile, { ...defaultDiscoveryState(now), currentWorkspace: { runId: 'legacy-run', cwd: workspace,
    strategy: 'snapshot-copy', metadata: {} } });
  await put(paths.planIndexFile, { schemaVersion: 1, plans: [{ id: 'legacy-plan', workspace: { cwd: workspace } }] });
  const migrated = await new WorkCycleStore(paths).migrateFromLegacy();
  assert.ok(migrated);
  assert.deepEqual(migrated.planIds, ['legacy-plan']);
  assert.equal(migrated.createdByRunId, 'legacy-run');
  const state = JSON.parse(await readFile(paths.stateFile, 'utf8'));
  assert.equal(state.activeWorkCycleId, migrated.id); assert.equal(state.currentWorkspace, undefined);
  const plan = JSON.parse(await readFile(paths.planIndexFile, 'utf8')).plans[0];
  assert.equal(plan.workCycleId, migrated.id); assert.equal(plan.workspace, undefined);
  assert.equal(await new WorkCycleStore(paths).migrateFromLegacy(), undefined);
  assert.equal((await new WorkCycleStore(paths).readIndex()).cycles.length, 1);
});

test('W5 0503 Always-On state and phase events survive cold reads with explicit budget and query bounds', async () => {
  const home = await directory('ao-state-');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const state = new DiscoveryStateStore(paths);
  await state.markFireStarted('parent', now);
  await state.markFireCompleted({ runId: 'parent', outcome: 'result_unknown', now });
  const cold = await new DiscoveryStateStore(paths).read(now);
  assert.equal(cold.lastRunId, 'parent'); assert.equal(cold.lastFireOutcome, 'result_unknown'); assert.equal(cold.todayRunCount, 1);
  assert.equal((await state.read(new Date('2026-10-24T00:00:00Z'))).todayRunCount, 0);
  const events = new AlwaysOnEventStore(paths);
  await events.appendEvent({ phase: 'discovery_started', runId: 'parent', projectKey: paths.projectKey,
    timestamp: now.toISOString() } as never);
  await events.appendEvent({ phase: 'discovery_completed', runId: 'parent', projectKey: paths.projectKey,
    timestamp: '2026-10-23T00:01:00.000Z' } as never);
  const recent = await new AlwaysOnEventStore(paths).readEvents({ since: '2026-10-23T00:00:30Z', limit: 1 });
  assert.equal(recent.length, 1); assert.equal(recent[0].runId, 'parent'); assert.equal(recent[0].phase, 'discovery_completed');
  await put(paths.stateFile, { schemaVersion: 999 });
  await assert.rejects(state.read(now), /Unsupported/);
  await put(paths.planIndexFile, { schemaVersion: 999, plans: [] });
  await assert.rejects(new DiscoveryPlanStore(paths).readIndex(), /Unsupported/);
});

test('W5 0705 native Cron cold history query skips malformed rows and limits by append order without dispatch', async () => {
  const home = await directory('cron-history-query-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths);
  assert.deepEqual(await store.listRuns(2), []);
  for (const [runId, startedAt] of [['first', '2026-10-23T00:02:00Z'], ['second', '2026-10-23T00:01:00Z']]) {
    await store.appendRun({ schemaVersion: 1, runId, taskId: 'task', sessionKey: `cron:${runId}`, projectKey, startedAt, outcome: 'completed' });
  }
  await fs.promises.appendFile(paths.runHistoryFile, '{broken-row\n' + JSON.stringify({ schemaVersion: 999, runId: 'future' }) + '\n');
  await store.appendRun({ schemaVersion: 1, runId: 'third', taskId: 'task', sessionKey: 'cron:third', projectKey,
    startedAt: '2026-10-23T00:00:00Z', outcome: 'result_unknown', error: { code: 'result_unknown', message: 'original uncertainty' } });
  const original = await readFile(paths.runHistoryFile); const mtime = (await fs.promises.stat(paths.runHistoryFile)).mtimeMs;
  const cold = new CronTaskStore(paths); const recent = await cold.listRuns(2);
  assert.deepEqual(recent.map(run => run.runId), ['third', 'second']); assert.equal(recent[0].error?.message, 'original uncertainty');
  assert.deepEqual((await cold.listRuns(50)).map(run => run.runId), ['third', 'second', 'first']);
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, skipToolCreation: true }); let effects = 0;
  runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    const publicResult = await runtime.listTasks({ includeHistory: true, limit: 2 });
    assert.deepEqual(publicResult.tasks, []); assert.deepEqual(publicResult.recentRuns, recent);
    assert.equal((await runtime.listTasks()).recentRuns, undefined); assert.equal(effects, 0);
  } finally { await runtime.stop(); }
  assert.equal(effects, 0); assert.ok((await readFile(paths.runHistoryFile)).equals(original));
  assert.equal((await fs.promises.stat(paths.runHistoryFile)).mtimeMs, mtime);
});

test('W5 0705 Always-On cold event query sorts timestamps filters inclusive boundary and preserves malformed source', async () => {
  const home = await directory('ao-event-query-'); const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const store = new AlwaysOnEventStore(paths); assert.deepEqual(await store.readEvents(), []);
  for (const [eventId, timestamp, phase] of [
    ['newest', '2026-10-23T00:02:00.000Z', 'run_completed'],
    ['oldest', '2026-10-23T00:00:00.000Z', 'discovery_started'],
    ['boundary', '2026-10-23T00:01:00.000Z', 'execution_started'],
  ] as const) await store.appendEvent({ schemaVersion: 1, eventId, runId: 'original-parent', projectKey: paths.projectKey, timestamp, phase });
  await fs.promises.appendFile(paths.eventsFile, '{broken-event\n\n');
  const original = await readFile(paths.eventsFile); const mtime = (await fs.promises.stat(paths.eventsFile)).mtimeMs;
  const cold = new AlwaysOnEventStore(paths);
  const all = await cold.readEvents(); assert.deepEqual(all.map(event => event.eventId), ['newest', 'boundary', 'oldest']);
  assert.ok(all.every(event => event.runId === 'original-parent' && event.projectKey === paths.projectKey));
  assert.deepEqual((await cold.readEvents({ since: '2026-10-23T00:01:00.000Z' })).map(event => event.eventId), ['newest', 'boundary']);
  assert.deepEqual((await cold.readEvents({ since: '2026-10-23T00:01:00.000Z', limit: 1 })).map(event => event.eventId), ['newest']);
  assert.deepEqual(await cold.readEvents({ since: '2026-10-23T00:02:00.001Z' }), []);
  assert.deepEqual((await cold.readEvents({ since: 'invalid-date', limit: 2 })).map(event => event.eventId), ['newest', 'boundary']);
  assert.ok((await readFile(paths.eventsFile)).equals(original)); assert.equal((await fs.promises.stat(paths.eventsFile)).mtimeMs, mtime);
});

test('W5 0715 native Cron manager merges loaded project history and fences duplicate task mutation by original project', async () => {
  const home = await directory('cron-manager-query-'); const projects = [join(home, 'one'), join(home, 'two')];
  const stores = projects.map(projectKey => new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })));
  for (const [index, store] of stores.entries()) {
    await store.putTask(task(projects[index], { nextRunAt: `2026-10-23T00:0${2 - index}:00.000Z` }));
    for (const minute of [index, index + 2]) await store.appendRun({ schemaVersion: 1, runId: `project-${index}-${minute}`,
      taskId: 'task', sessionKey: `original-session-${index}`, projectKey: projects[index],
      startedAt: `2026-10-23T00:0${minute}:00.000Z`, outcome: 'completed' });
  }
  let effects = 0; const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() {} });
  try {
    await manager.listTasks({ projectKey: join(projects[0], 'child', '..') }); await manager.listTasks({ projectKey: projects[1] });
    const all = await manager.listTasks({ includeHistory: true, limit: 2 });
    assert.deepEqual(all.tasks.map(value => value.projectKey), [projects[1], projects[0]]);
    assert.deepEqual(all.recentRuns?.map(run => run.runId), ['project-1-3', 'project-0-2']);
    const scoped = await manager.listTasks({ projectKey: projects[0], includeHistory: true, limit: 1 });
    assert.deepEqual(scoped.recentRuns?.map(run => run.runId), ['project-0-2']); assert.equal(scoped.tasks.length, 1);
    const listTool = manager.getTools().find(tool => tool.name === 'cron_list')!;
    const listed = await listTool.execute({ projectKey: projects[1], includeHistory: true, limit: 1 } as never, { cwd: projects[0] } as never);
    assert.deepEqual((listed.data as any).recentRuns.map((run: any) => run.runId), ['project-0-2']);
    for (const action of [() => manager.deleteTask({ taskId: 'task' }), () => manager.runTaskNow({ taskId: 'task' }),
      () => manager.updateTask({ taskId: 'task', expectedRevision: 0, message: 'forbidden' }), () => manager.stopTask({ taskId: 'task' })]) {
      await assert.rejects(action(), /ambiguous across projects/);
    }
    assert.equal((await stores[0].getTask('task'))?.message, 'Local proof'); assert.equal((await stores[1].getTask('task'))?.message, 'Local proof');
    assert.deepEqual(await manager.deleteTask({ taskId: 'task', projectKey: projects[0] }), { deleted: true, stoppedRunId: undefined });
    assert.equal(await new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey: projects[0] })).getTask('task'), undefined);
    assert.equal((await stores[1].getTask('task'))?.projectKey, projects[1]); assert.equal(effects, 0);
  } finally { await manager.stop(); }
  await assert.rejects(manager.listTasks({ projectKey: projects[0] }), /draining/); assert.equal(effects, 0);
});

test('W5 0715 Always-On manager acquires only normalized enabled projects and rejects unknown controls without Gateway effects', async () => {
  const home = await directory('ao-manager-projects-'); const one = join(home, 'one'), two = join(home, 'two'), disabled = join(home, 'disabled');
  const config = parseAlwaysOnConfig({ projects: { [join(one, 'child', '..')]: { enabled: true }, [two]: { enabled: true }, [disabled]: { enabled: false } } }, [])!;
  const native = createNativeAlwaysOnProjectStorageProvider(); const acquisitions: string[] = []; let effects = 0;
  const manager = createAlwaysOnManager({ config, pilotHome: home, alwaysOnStorageProvider: {
    create(input) { acquisitions.push(input.projectKey); return native.create(input); },
  } });
  assert.deepEqual(acquisitions, [one, two]); assert.equal(manager.getTools().length, 4);
  assert.equal(new Set(manager.getTools().map(tool => tool.name)).size, 4);
  assert.equal(manager.getSessionOverrides(), manager.getSessionOverrides());
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    for (const projectKey of [disabled, join(home, 'unknown')]) {
      assert.equal((await manager.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'project_not_found');
      assert.equal((await manager.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Local' })).error?.code, 'project_not_found');
      const aborted = await manager.abortRun({ projectKey, sessionKey: 'original' }); assert.equal(aborted.aborted, false);
      assert.equal(aborted.error?.code, 'project_not_found');
    }
    for (const projectKey of [one, two]) {
      assert.equal((await manager.rerunPlan({ projectKey, planId: 'missing' })).error?.code, 'plan_not_found');
    }
    assert.deepEqual(acquisitions, [one, two]); assert.equal(effects, 0);
  } finally { await manager.stop(); }
  assert.equal(effects, 0); assert.equal(existsSync(resolveAlwaysOnPaths({ pilotHome: home, projectKey: disabled }).projectDir), false);
});

test('W5 0755 Always-On scheduler startup failure retries original owner and stop drains pending failed startup', async () => {
  for (const stoppingDuringRead of [false, true]) {
    const home = await directory('ao-start-failure-reentry-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey }); await storage.stateStore.setDormant(now);
    const originalRead = storage.stateStore.read.bind(storage.stateStore); const original = new Error('original dormant restore refusal');
    let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; }); let reads = 0, acquired = 0, closed = 0;
    storage.stateStore.read = async date => { reads++; if (reads === 1) { entered(); await gate; throw original; } return originalRead(date); };
    const originalWatch = fs.watch; (fs as any).watch = () => { acquired++; return { on() { return this; }, close() { closed++; } }; }; syncBuiltinESMExports();
    const scheduler = new DiscoveryScheduler({ config: defaultAlwaysOnConfig(), projectKey, paths: storage.paths, stateStore: storage.stateStore,
      cycleStore: storage.cycleStore, leases: new ChannelLeaseRegistry(() => now), isSessionInFlight: () => false,
      fire: { async run() { assert.fail('No fire during startup'); } } as never, now: () => now, uuid: () => 'forbidden', logger: { info() {}, warn() {} } });
    const starting = scheduler.start(); const observed = assert.rejects(starting, error => error === original);
    try {
      assert.equal(scheduler.start(), starting); await began;
      if (stoppingDuringRead) {
        const stopping = scheduler.stop(); assert.equal(scheduler.stop(), stopping); let drained = false; void stopping.then(() => { drained = true; });
        await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false); assert.equal(acquired, 0);
        release(); await observed; await stopping; assert.equal(drained, true);
        await scheduler.start(); assert.equal(reads, 1); assert.equal(acquired, 0);
      } else {
        release(); await observed; await scheduler.start(); assert.equal(reads, 2); assert.equal(acquired, 1);
        await scheduler.start(); assert.equal(reads, 2); await scheduler.stop(); assert.equal(closed, 1);
      }
    } finally { release(); await observed; await scheduler.stop(); (fs as any).watch = originalWatch; syncBuiltinESMExports(); }
    assert.equal(closed, acquired);
  }
});

test('W5 0755 Always-On manager seals all controls and drains both original project runs before shutdown resolves', async () => {
  const home = await directory('ao-manager-all-project-drain-'); const projects = [join(home, 'one'), join(home, 'two')];
  const native = createNativeAlwaysOnProjectStorageProvider();
  for (const projectKey of projects) {
    const storage = native.create({ pilotHome: home, projectKey }); const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now); const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original drain plan');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  }
  const config = parseAlwaysOnConfig({ projects: Object.fromEntries(projects.map(projectKey => [projectKey, { enabled: true }])) }, [])!;
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'drain-parent' });
  const releases: (() => void)[] = []; const gates = projects.map(() => new Promise<void>(resolve => { releases.push(resolve); }));
  let entered!: () => void; const both = new Promise<void>(resolve => { entered = resolve; }); const submits: any[] = [], closes: string[] = [];
  const gateway = { async *submitTurn(input: any) { submits.push(input); if (input.runId.endsWith('.execute')) {
    if (submits.length === 2) entered(); await gates[projects.indexOf(input.projectKey)];
  } yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' } as const;
  }, async abortTurn() { assert.fail('No physical abort contract for AO stop'); }, async closeSession(input: any) { closes.push(input.sessionKey); } };
  manager.bindAgentGateway(gateway); const pending = projects.map(projectKey => manager.rerunPlan({ projectKey, planId: 'plan' }));
  try {
    await both; const stopping = manager.stop(); assert.equal(manager.stop(), stopping); let drained = false; void stopping.then(() => { drained = true; });
    for (const projectKey of projects) {
      assert.equal((await manager.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'not_ready');
      assert.equal((await manager.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Local' })).error?.code, 'not_ready');
      assert.equal((await manager.abortRun({ projectKey, sessionKey: 'late' })).error?.code, 'not_ready');
    }
    await assert.rejects(manager.start(), /draining/); assert.throws(() => manager.bindAgentGateway(gateway), /draining/);
    assert.equal(submits.length, 2); releases[0](); await pending[0]; await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false);
    releases[1](); await pending[1]; await stopping; assert.equal(drained, true); assert.equal(submits.length, 4); assert.equal(closes.length, 4);
    assert.ok(closes.every(key => manager.getSessionOverrides().get(key) === undefined));
    for (const projectKey of projects) {
      const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const history = (await readFile(paths.runHistoryFile, 'utf8')).trim().split('\n').map(JSON.parse);
      assert.equal(history.length, 1); assert.equal(history[0].runId, 'drain-parent'); assert.equal(history[0].outcome, 'executed');
      assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan'))?.status, 'completed_no_report');
    }
  } finally { releases.forEach(release => release()); await Promise.allSettled(pending); await manager.stop(); }
});

test('W5 0800 native query enum admission preserves supported records and refuses unsupported input without rewrite', async () => {
  const home = await directory('native-query-admission-'); const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const plans = new DiscoveryPlanStore(paths); const cycles = new WorkCycleStore(paths);
  const planStatuses = ['ready', 'executing', 'completed', 'completed_no_report', 'failed', 'result_unknown', 'archived'] as const;
  for (const status of planStatuses) await plans.upsert({ id: status, title: status, createdAt: now.toISOString(), status,
    summary: 'Local', rationale: 'Local', dedupeKey: status, sourceRunId: 'original', planFilePath: 'original.md' });
  assert.deepEqual((await new DiscoveryPlanStore(paths).readIndex()).plans.map(record => record.status), planStatuses);
  const cycleStatuses = ['active', 'applying', 'applied', 'archived', 'result_unknown'] as const;
  for (const status of cycleStatuses) { await cycles.create({ runId: 'original', projectKey, strategy: 'snapshot-copy', cwd: home, metadata: {} }, 'original', status, now); await cycles.updateStatus(status, status, now); }
  assert.deepEqual((await new WorkCycleStore(paths).readIndex()).cycles.map(record => record.status), cycleStatuses);
  for (const [path, store, field] of [[paths.planIndexFile, plans, 'plans'], [paths.cycleIndexFile, cycles, 'cycles']] as const) {
    const index = JSON.parse(await readFile(path, 'utf8')); delete index[field][0].status; const bytes = JSON.stringify(index); await writeFile(path, bytes);
    await assert.rejects(store.readIndex(), /status|Invalid|Unsupported/); assert.equal(await readFile(path, 'utf8'), bytes);
  }
  const event = { schemaVersion: 1 as const, eventId: 'event', runId: 'original', projectKey, phase: 'run_completed' as const, timestamp: now.toISOString() };
  await mkdir(dirname(paths.eventsFile), { recursive: true });
  for (const invalid of [{ ...event, phase: 'future-phase' }, { ...event, timestamp: 'invalid' }, { ...event, runId: '' }, { ...event, eventId: undefined }, { ...event, projectKey: null }]) {
    const bytes = JSON.stringify(invalid) + '\n'; await writeFile(paths.eventsFile, bytes);
    await assert.rejects(new AlwaysOnEventStore(paths).readEvents(), /Unsupported|schema|required/); assert.equal(await readFile(paths.eventsFile, 'utf8'), bytes);
  }
  await writeFile(paths.eventsFile, 'malformed-json\n' + JSON.stringify(event) + '\n');
  assert.deepEqual(await new AlwaysOnEventStore(paths).readEvents(), [event]);
  const cron = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  await cron.appendRun({ schemaVersion: 1, runId: 'original', taskId: 'task', sessionKey: 'cron:task', projectKey, startedAt: now.toISOString(), outcome: 'completed' });
  assert.deepEqual(await cron.listRuns(0), []); assert.deepEqual(await cron.listRuns(-1), []); assert.equal((await cron.listRuns(1))[0]?.runId, 'original');
});

test('W5 0805 same native plan rerun is exclusive across runtimes and failure releases admission for original retry', async () => {
  const home = await directory('ao-rerun-exclusive-'); const projectKey = join(home, 'project');
  const native = createNativeAlwaysOnProjectStorageProvider(); const storage = native.create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now); const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original exclusive plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; }); const original = new Error('original prelude read refusal');
  const getRecord = storage.planStore.getRecord.bind(storage.planStore); let reads = 0;
  storage.planStore.getRecord = async id => { reads++; if (reads === 1) { entered(); await gate; throw original; } return getRecord(id); };
  const submits: string[] = [];
  const runtimes = [storage, native.create({ pilotHome: home, projectKey })].map((stores, index) => {
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, now: () => now,
      uuid: () => `owner-${index}`, alwaysOnStorageProvider: { create: () => stores }, skipToolCreation: true });
    runtime.bindAgentGateway({ async *submitTurn(input) { submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; }, async abortTurn() {}, async closeSession() {} }); return runtime;
  });
  const first = runtimes[0].rerunPlan({ projectKey, planId: 'plan' }); const failed = assert.rejects(first, error => error === original);
  try {
    await began; const refused = await runtimes[1].rerunPlan({ projectKey, planId: 'plan' }); assert.equal(refused.error?.code, 'result_unknown'); assert.deepEqual(submits, []);
    release(); await failed; assert.equal((await getRecord('plan'))?.status, 'ready');
    assert.equal((await runtimes[1].rerunPlan({ projectKey, planId: 'plan' })).error, undefined);
    assert.deepEqual(submits, ['owner-1.execute', 'owner-1.report']);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'owner-1');
  } finally { release(); await failed; await Promise.all(runtimes.map(runtime => runtime.stop())); }
});

test('W5 0805 Always-On stop drains all admitted advisory event refusals and preserves original business history', async () => {
  const home = await directory('ao-phase-refusal-drain-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now); const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original event refusal plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; }); let admitted = 0, settled = 0;
  const original = new Error('original delayed phase append refusal'); storage.eventStore.appendEvent = async () => { admitted++; await gate; settled++; throw original; };
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'advisory-drain-parent', alwaysOnStorageProvider: { create: () => storage }, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() { yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; }, async abortTurn() {}, async closeSession() {} });
  try {
    assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error, undefined); assert.ok(admitted >= 6); assert.equal(settled, 0);
    let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    release(); await stopping; assert.equal(settled, admitted); assert.equal(stopped, true);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(history.length, 1); assert.equal(history[0].outcome, 'executed'); assert.equal(history[0].error, undefined);
    assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('plan'))?.status, 'completed_no_report');
  } finally { release(); await runtime.stop(); }
});

test('W5 0810 Always-On manager settles every original project stop and preserves original rejection reasons', async () => {
  const home = await directory('ao-manager-stop-failures-'); const projects = [join(home, 'one'), join(home, 'two')];
  const failures = projects.map(projectKey => new Error(`original stop diagnostic failure ${projectKey}`)); const stopped: string[] = []; let effects = 0;
  const config = parseAlwaysOnConfig({ projects: Object.fromEntries(projects.map(projectKey => [projectKey, { enabled: true }])) }, [])!;
  const manager = createAlwaysOnManager({ config, pilotHome: home, logger: { warn() {}, info(message, data) {
    if (message === 'always-on runtime stopped') { const projectKey = data?.projectKey as string; stopped.push(projectKey); throw failures[projects.indexOf(projectKey)]; }
  } } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  const stopping = manager.stop(); assert.equal(manager.stop(), stopping);
  await assert.rejects(stopping, error => error instanceof AggregateError && error.errors.length === 2 && error.errors.every((reason, index) => reason === failures[index]));
  assert.deepEqual(stopped, projects); assert.equal(effects, 0); assert.equal(manager.stop(), stopping);
  await assert.rejects(manager.stop(), error => error instanceof AggregateError && error.errors[0] === failures[0]);
  assert.equal((await manager.rerunPlan({ projectKey: projects[1], planId: 'late' })).error?.code, 'not_ready');
  assert.deepEqual(stopped, projects); assert.equal(effects, 0);
});

test('W5 0815 Cron failed provider acquisition preserves original error and same manager retries without leaked dispatch', async () => {
  const home = await directory('cron-provider-acquisition-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths);
  const original = new Error('original cron provider acquisition refusal'); let creates = 0, records = 0, effects = 0, disposes = 0;
  Object.assign(store, { dispose() { disposes++; } });
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, cronStorageProvider: {
    create(input) { creates++; assert.equal(input.projectKey, projectKey); if (creates === 1) throw original; return { paths, taskStore: store }; },
    async migrateLegacy() {}, async listProjectKeys() { return []; }, async recordProjectKey() { records++; },
  } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    await assert.rejects(manager.listTasks({ projectKey }), error => error === original); assert.equal(records, 0); assert.equal(effects, 0);
    assert.deepEqual((await manager.listTasks({ projectKey })).tasks, []); assert.equal(creates, 2); assert.equal(records, 1);
    await manager.listTasks({ projectKey }); assert.equal(creates, 2); assert.equal(effects, 0);
  } finally { await manager.stop(); }
  assert.equal(disposes, 0); assert.equal(effects, 0); assert.equal(existsSync(paths.tasksFile), false);
});

test('W5 0815 Always-On constructor acquisition refusal preserves original provider error and stops later project acquisition', async () => {
  const home = await directory('ao-provider-acquisition-'); const projects = [join(home, 'one'), join(home, 'two'), join(home, 'three')];
  const config = parseAlwaysOnConfig({ projects: Object.fromEntries(projects.map(projectKey => [projectKey, { enabled: true }])) }, [])!;
  const native = createNativeAlwaysOnProjectStorageProvider(); const original = new Error('original AO provider acquisition refusal');
  const acquisitions: string[] = []; let failing = true, effects = 0, disposes = 0;
  const provider = { create(input: { pilotHome: string; projectKey: string }) { acquisitions.push(input.projectKey);
    if (input.projectKey === projects[1] && failing) throw original;
    const storage = native.create(input); Object.assign(storage, { dispose() { disposes++; } }); return storage;
  } };
  assert.throws(() => createAlwaysOnManager({ config, pilotHome: home, alwaysOnStorageProvider: provider }), error => error === original);
  assert.deepEqual(acquisitions, projects.slice(0, 2)); assert.equal(disposes, 0);
  assert.ok(projects.every(projectKey => !existsSync(resolveAlwaysOnPaths({ pilotHome: home, projectKey }).projectDir)));
  failing = false; const manager = createAlwaysOnManager({ config, pilotHome: home, alwaysOnStorageProvider: provider });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  await manager.stop(); assert.deepEqual(acquisitions, [...projects.slice(0, 2), ...projects]); assert.equal(effects, 0); assert.equal(disposes, 0);
  assert.ok(projects.every(projectKey => !existsSync(resolveAlwaysOnPaths({ pilotHome: home, projectKey }).projectDir)));
});

test('W5 0820 public Always-On manager retries original failed startup and stop fences later project activation', async () => {
  for (const stopDuringStart of [false, true]) {
    const home = await directory('ao-manager-start-reentry-'); const projects = [join(home, 'one'), join(home, 'two')];
    const native = createNativeAlwaysOnProjectStorageProvider(); const stores = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
    for (let index = 0; index < projects.length; index++) { await mkdir(projects[index]); await stores[index].stateStore.setDormant(now); }
    const original = new Error('original first project startup refusal'); let entered!: () => void, release!: () => void;
    const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; }); const reads = [0, 0];
    stores.forEach((storage, index) => { const read = storage.stateStore.read.bind(storage.stateStore); storage.stateStore.read = async date => {
      reads[index]++; if (index === 0 && reads[index] === 1) { entered(); await gate; if (!stopDuringStart) throw original; } return read(date);
    }; });
    const config = parseAlwaysOnConfig({ projects: Object.fromEntries(projects.map(projectKey => [projectKey, { enabled: true }])) }, [])!;
    const manager = createAlwaysOnManager({ config, pilotHome: home, alwaysOnStorageProvider: { create: input => stores[projects.indexOf(input.projectKey)] }, now: () => now });
    let acquired = 0, closed = 0, effects = 0; const originalWatch = fs.watch;
    (fs as any).watch = () => { acquired++; return { on() { return this; }, close() { closed++; } }; }; syncBuiltinESMExports();
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    const starting = manager.start(); const observed = starting.then(() => undefined, error => error);
    try {
      await began;
      if (stopDuringStart) {
        const stopping = manager.stop(); let drained = false; void stopping.then(() => { drained = true; });
        await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false); release();
        const error = await observed; assert.match(error.message, /draining/); await stopping;
        assert.deepEqual(reads, [1, 0]); assert.equal(acquired, 0); await assert.rejects(manager.start(), /draining/);
      } else {
        release(); assert.equal(await observed, original); assert.deepEqual(reads, [1, 0]);
        await manager.start(); assert.deepEqual(reads, [2, 1]); assert.equal(acquired, 2);
        await manager.start(); assert.deepEqual(reads, [2, 1]); await manager.stop(); assert.equal(closed, 2);
      }
      assert.equal(effects, 0);
    } finally { release(); await observed; await manager.stop(); (fs as any).watch = originalWatch; syncBuiltinESMExports(); }
    assert.equal(closed, acquired);
  }
});

test('W5 0715 Cron manager stop fences late startup enumeration and preserves original provider failure', async () => {
  for (const fail of [false, true]) {
    const home = await directory('cron-manager-start-stop-'); const projectKey = join(home, 'project');
    let entered!: () => void, release!: () => void, acquisitions = 0, records = 0, effects = 0;
    const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
    const original = new Error('original project enumeration failure');
    const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, cronStorageProvider: {
      async migrateLegacy() {}, async listProjectKeys() { entered(); await gate; if (fail) throw original; return [projectKey]; },
      create() { acquisitions++; throw new Error('Late project acquisition forbidden'); }, async recordProjectKey() { records++; },
    } });
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    const starting = manager.start(); const observed = starting.then(() => undefined, error => error);
    try {
      await began; const stopped = manager.stop(); assert.equal(manager.stop(), stopped); await stopped;
      assert.equal(acquisitions, 0); release(); const error = await observed;
      if (fail) assert.equal(error, original); else assert.match(error.message, /draining/);
      assert.equal(acquisitions, 0); assert.equal(records, 0); assert.equal(effects, 0);
      await assert.rejects(manager.createTask({ projectKey, message: 'forbidden', schedule: { type: 'delay', amount: 1, unit: 'hour' } }), /draining/);
      await assert.rejects(manager.start(), /draining/);
    } finally { release(); await observed; await manager.stop(); }
  }
});

test('W5 0715 concurrent Always-On manager reruns use shared report tool with isolated original project contexts', async () => {
  const home = await directory('ao-manager-concurrent-report-'); const projects = [join(home, 'one'), join(home, 'two')];
  const native = createNativeAlwaysOnProjectStorageProvider();
  for (const projectKey of projects) {
    const storage = native.create({ pilotHome: home, projectKey }); const workspace = join(storage.paths.snapshotsDir, 'original');
    await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original shared-id plan');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  }
  const config = parseAlwaysOnConfig({ projects: Object.fromEntries(projects.map(projectKey => [projectKey, { enabled: true }])) }, [])!;
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'shared-parent' });
  const reportTool = manager.getTools().find(tool => tool.name === 'always_on_report')!;
  let release!: () => void, entered!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const both = new Promise<void>(resolve => { entered = resolve; }); const reports: string[] = [], closes: string[] = [], submissions: string[] = [];
  manager.bindAgentGateway({ async *submitTurn(input) {
    submissions.push(`${input.projectKey}:${input.runId}`);
    assert.equal(manager.getSessionOverrides().get(input.sessionKey)?.cwd, join(resolveAlwaysOnPaths({ pilotHome: home, projectKey: input.projectKey! }).snapshotsDir, 'original'));
    if (input.runId === 'shared-parent.report') {
      reports.push(input.sessionKey); if (reports.length === 2) entered(); await gate;
      const result = await reportTool.execute({ content: `# Original report\n\n## Notes\nProject ${input.projectKey}` }, { sessionId: input.sessionKey } as never);
      assert.equal((result.data as any).reportFilePath, join(resolveAlwaysOnPaths({ pilotHome: home, projectKey: input.projectKey! }).reportsDir, 'shared-parent.md'));
    }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  const pending = projects.map(projectKey => manager.rerunPlan({ projectKey, planId: 'plan' }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([both, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Two project reports did not overlap')), 4000); })]);
    clearTimeout(timer); assert.equal(new Set(reports).size, 2);
    assert.ok(reports.every(key => manager.getSessionOverrides().get(key) !== undefined));
    release(); const results = await Promise.all(pending); assert.ok(results.every(result => result.runId === 'shared-parent' && result.error === undefined));
    assert.equal(submissions.length, 4); assert.equal(closes.length, 4); assert.equal(new Set(closes).size, 4);
    assert.ok(closes.every(key => manager.getSessionOverrides().get(key) === undefined));
    for (const projectKey of projects) {
      const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const plan = await new DiscoveryPlanStore(paths).getRecord('plan');
      assert.equal(plan?.status, 'completed'); assert.equal(plan?.workCycleId, 'cycle');
      const report = await readFile(join(paths.reportsDir, 'shared-parent.md'), 'utf8'); assert.ok(report.includes(`Project ${projectKey}`));
      assert.ok(!report.includes(`Project ${projects.find(value => value !== projectKey)}`));
      const history = (await readFile(paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      assert.equal(history.length, 1); assert.equal(history[0].runId, 'shared-parent'); assert.equal(history[0].workCycleId, 'cycle');
    }
    await assert.rejects(reportTool.execute({ content: '# Late report' }, { sessionId: reports[0] } as never), /outside of an Always-On/);
  } finally { clearTimeout(timer); release(); await Promise.allSettled(pending); await manager.stop(); }
});

test('W5 0730 Always-On failed exact-run abort preserves admitted context and stop drains original execution', async () => {
  const home = await directory('ao-abort-failure-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original abort fixture');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; }); const requests: string[] = [], aborts: any[] = [], closes: string[] = [];
  const original = new Error('original exact-run abort rejection'); const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, now: () => now, uuid: () => 'abort-parent',
    alwaysOnStorageProvider: { create: () => storage }, runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    requests.push(input.runId!); if (input.runId === 'abort-parent.execute') { entered(); await gate; }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn(input) { aborts.push(input); throw original; }, async closeSession(input) { closes.push(input.sessionKey); } });
  const pending = runtime.rerunPlan({ projectKey, planId: 'plan' });
  try {
    await began; const sessionKey = DiscoveryFire.deriveExecutionSessionKey(projectKey, 'abort-parent');
    const refused = await runtime.abortRun({ projectKey, sessionKey, reason: 'original local cancellation' });
    assert.equal(refused.aborted, false); assert.equal(refused.error?.code, 'abort_failed'); assert.equal(refused.error?.message, original.message);
    assert.equal(refused.runId, 'abort-parent');
    assert.deepEqual(aborts, [{ sessionKey, runId: 'abort-parent.execute', reason: 'original local cancellation' }]);
    assert.equal(contexts.get(sessionKey)?.runId, 'abort-parent'); assert.equal(overrides.get(sessionKey)?.cwd, workspace);
    assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('plan'))?.status, 'executing');
    let stopped = false; const stop = runtime.stop().then(() => { stopped = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'not_ready');
    release(); assert.equal((await pending).error, undefined); await stop;
    assert.deepEqual(requests, ['abort-parent.execute', 'abort-parent.report']); assert.equal(aborts.length, 1);
    assert.equal(closes.length, 2); assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'abort-parent'); assert.equal(history[0].outcome, 'executed');
  } finally { release(); await Promise.allSettled([pending]); await runtime.stop(); }
});

test('W5 0730 Always-On advisory phase event observer and turn log failures retain original confirmed history', async () => {
  const home = await directory('ao-advisory-failures-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original advisory fixture');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const eventFailure = new Error('original phase append failure'); const turnFailure = new Error('original turn log failure');
  const observerFailure = new Error('original observer failure'); let phaseWrites = 0, turnWrites = 0, callbacks = 0;
  storage.eventStore.appendEvent = async () => { phaseWrites++; throw eventFailure; };
  storage.reportStore.appendRunEvent = async () => { turnWrites++; throw turnFailure; };
  const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides(); const sink = new RuntimeEntityStore();
  const submits: string[] = [], closes: string[] = [];
  const fire = new DiscoveryFire({ ...storage, projectKey, config: defaultAlwaysOnConfig(), now: () => now, uuid: () => 'unused',
    runContexts: contexts, sessionOverrides: overrides, workspaceRegistry: new WorkspaceProviderRegistry(), entityObservationSink: sink,
    onTurnEvent() { callbacks++; throw observerFailure; }, gateway: { async *submitTurn(input) {
      submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } } });
  const result = await fire.rerunPlan({ runId: 'advisory-parent', planId: 'plan', startedAt: now });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(result.outcome, 'executed'); assert.equal(result.error, undefined);
  assert.equal(callbacks, 2); assert.equal(turnWrites, 2); assert.ok(phaseWrites >= 6);
  assert.deepEqual(submits, ['advisory-parent.execute', 'advisory-parent.report']); assert.equal(closes.length, 2);
  assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
  assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('plan'))?.status, 'completed_no_report');
  const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.equal(history.length, 1); assert.equal(history[0].runId, 'advisory-parent'); assert.equal(history[0].outcome, 'executed');
  assert.equal(history[0].error, undefined);
  const observed = closes.flatMap(sessionId => sink.query({ projectId: projectKey, sessionId }).records);
  assert.deepEqual(observed.map(record => (record.data.entityChange as any).entity.id).sort(), submits.slice().sort());
});

test('W5 0503 Always-On unknown plan and cycle refuse retry before Gateway effects', async () => {
  const home = await directory('ao-unknown-');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey: paths.projectKey,
    uuid: () => 'retry', skipToolCreation: true });
  let submits = 0;
  runtime.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() {}, async closeSession() {} });
  await put(paths.planIndexFile, { schemaVersion: 1, plans: [{ id: 'unknown-plan', status: 'result_unknown' }] });
  await put(paths.cycleIndexFile, { schemaVersion: 1, cycles: [{ id: 'unknown-cycle', status: 'result_unknown', planIds: [] }] });
  try {
    assert.equal((await runtime.rerunPlan({ projectKey: paths.projectKey, planId: 'unknown-plan' })).error?.code, 'result_unknown');
    assert.equal((await runtime.applyCycle({ projectKey: paths.projectKey, workCycleId: 'unknown-cycle', projectName: 'fixture' })).error?.code, 'result_unknown');
    assert.equal(submits, 0);
  } finally { await runtime.stop(); }
});

test('W5 0503 parser and discovery gate contracts preserve selected defaults and first failure', () => {
  const cronDiagnostics: any[] = [];
  const cron = parseCronConfig({ timezone: 'Invalid/Zone', maxConcurrentRuns: -1, unknown: true }, cronDiagnostics)!;
  assert.equal(cron.timezone, 'UTC'); assert.equal(cron.maxConcurrentRuns, 1);
  assert.ok(cronDiagnostics.some(d => d.code === 'CRON_TIMEZONE_INVALID'));
  assert.ok(cronDiagnostics.some(d => d.code === 'CRON_UNKNOWN_FIELD'));
  const aoDiagnostics: any[] = [];
  const ao = parseAlwaysOnConfig({ enabled: true, language: 'bad', trigger: { dailyBudget: -1 }, projects: {} }, aoDiagnostics)!;
  assert.equal(ao.trigger.dailyBudget, 4); assert.equal(ao.language, undefined);
  assert.ok(aoDiagnostics.some(d => d.code === 'ALWAYS_ON_FIELD_REMOVED'));
  const projectKey = '/fixture';
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const input = { projectKey, config, state: defaultDiscoveryState(now), leases: [], now, projectExists: true, lockHeld: false };
  assert.deepEqual(evaluateAlwaysOnDiscoveryGates({ ...input, projectExists: false, lockHeld: true }), { ok: false, reason: 'project_missing' });
  assert.deepEqual(evaluateAlwaysOnDiscoveryGates({ ...input, sessionInFlight: true, lockHeld: true }), { ok: false, reason: 'agent_busy' });
  assert.deepEqual(evaluateAlwaysOnDiscoveryGates({ ...input, lockHeld: true }), { ok: false, reason: 'lock_busy' });
  assert.equal(evaluateAlwaysOnDiscoveryGates(input).ok, true);
});

test('W5 0503 cron production mutation reaches queryable entity sink without reverse dispatch', async () => {
  const home = await directory('observe-'); const projectKey = join(home, 'project');
  const sink = new RuntimeEntityStore();
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey,
    entityObservationSink: sink, now: () => now, uuid: () => 'observed', skipToolCreation: true });
  try {
    const created = await runtime.createTask({ projectKey, message: 'Observed', schedule: { type: 'delay', amount: 1, unit: 'hour' } });
    const page = sink.query({ projectId: projectKey, sessionId: created.task.sessionKey });
    assert.equal(page.records.length, 1); assert.ok(isRuntimeRecord(page.records[0]));
    const change = page.records[0].data.entityChange as any;
    assert.equal(change.entity.id, 'observed'); assert.equal(change.entity.owner, 'cron');
    assert.equal(change.afterRevision, 0);
    assert.deepEqual(sink.query({ projectId: projectKey, sessionId: created.task.sessionKey }).records, page.records);
    assert.equal((await runtime.listTasks({})).tasks.length, 1);
  } finally { await runtime.stop(); }
});

test('W5 0503 composed Always-On rerun commits execution report and phase query identities without live provider', async () => {
  const home = await directory('ao-composed-');
  const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const workspace = join(paths.snapshotsDir, 'existing'); await mkdir(workspace, { recursive: true });
  await new WorkCycleStore(paths).create({ runId: 'initial', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'initial', 'cycle', now);
  await new DiscoveryStateStore(paths).setActiveWorkCycleId('cycle', now);
  const plans = new DiscoveryPlanStore(paths);
  const planFilePath = await plans.writePlanMarkdown('plan', '# Local plan\nDo the local action');
  await plans.upsert({ id: 'plan', title: 'Local', createdAt: now.toISOString(), status: 'ready', summary: 'Local',
    rationale: 'fixture', dedupeKey: 'local', sourceRunId: 'initial', planFilePath });
  const sink = new RuntimeEntityStore(); const overrides = new SessionConfigOverrides();
  const submits: string[] = [], closes: string[] = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'composed-parent', entityObservationSink: sink, sessionOverrides: overrides });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push(input.runId!);
    const context = runtime.getRunContexts().get(input.sessionKey);
    assert.equal(context?.runId, 'composed-parent');
    assert.equal(context?.projectKey, projectKey);
    assert.equal(overrides.get(input.sessionKey)?.cwd, workspace);
    if (input.runId === 'composed-parent.execute') {
      assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan'))?.status, 'executing');
      assert.ok((await new WorkCycleStore(paths).getRecord('cycle'))?.planIds.includes('plan'));
    } else {
      const tool = runtime.getTools().find(tool => tool.name === 'always_on_report'); assert.ok(tool);
      const result = await tool.execute({ content: '# Local report\n\n## Notes\nLocal fixture.' }, { sessionId: input.sessionKey } as never);
      assert.equal((result.data as { ok: boolean }).ok, true);
    }
    yield { type: 'turn_started', runId: input.runId };
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    const result = await runtime.rerunPlan({ projectKey, planId: 'plan' });
    assert.equal(result.error, undefined); assert.equal(result.runId, 'composed-parent');
    assert.deepEqual(submits, ['composed-parent.execute', 'composed-parent.report']);
    assert.equal(closes.length, 2);
    const plan = await new DiscoveryPlanStore(paths).getRecord('plan');
    assert.equal(plan?.status, 'completed'); assert.equal(plan?.workCycleId, 'cycle');
    assert.match(await readFile(join(paths.reportsDir, 'composed-parent.md'), 'utf8'), /runId: composed-parent/);
    const history = (await readFile(paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'composed-parent'); assert.equal(history[0].outcome, 'executed');
    const records = closes.flatMap(sessionId => sink.query({ projectId: projectKey, sessionId }).records);
    assert.deepEqual(records.map(record => (record.data.entityChange as any).entity.id).sort(),
      ['composed-parent.execute', 'composed-parent.report']);
    assert.deepEqual(closes.flatMap(sessionId => sink.query({ projectId: projectKey, sessionId }).records), records);
    for (const sessionKey of closes) { assert.equal(runtime.getRunContexts().get(sessionKey), undefined); assert.equal(overrides.get(sessionKey), undefined); }
    assert.equal(submits.length, 2);
  } finally { await runtime.stop(); }
});

test('W5 0655 Always-On report absence and unknown degrade completed execution with original cold linkage', async () => {
  for (const reportUnknown of [false, true]) {
    const home = await directory('ao-report-degraded-'); const projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original local plan');
    await storage.planStore.upsert({ id: 'plan', title: 'Local', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides(); const submits: string[] = [], closes: string[] = [];
    const fire = new DiscoveryFire({ ...storage, projectKey, config: defaultAlwaysOnConfig(), now: () => now, uuid: () => 'unused',
      runContexts: contexts, sessionOverrides: overrides, workspaceRegistry: new WorkspaceProviderRegistry(),
      gateway: { async *submitTurn(input) {
        submits.push(input.runId!);
        if (input.runId === 'report-parent.report' && reportUnknown) yield { type: 'error', code: 'result_unknown', message: 'original report terminal unknown' };
        else yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } } });
    const result = await fire.rerunPlan({ runId: 'report-parent', planId: 'plan', startedAt: now });
    assert.equal(result.outcome, 'executed'); assert.equal(result.error?.code, reportUnknown ? 'result_unknown' : undefined);
    assert.deepEqual(submits, ['report-parent.execute', 'report-parent.report']);
    const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
    assert.equal(plan?.status, 'completed_no_report'); assert.equal(plan?.workCycleId, 'cycle');
    assert.equal(plan?.reportFilePath, 'reports/report-parent.md');
    assert.equal(result.reportFilePath, join(storage.paths.reportsDir, 'report-parent.md'));
    const report = await readFile(result.reportFilePath!, 'utf8'); assert.match(report, /runId: report-parent/);
    assert.match(report, reportUnknown ? /original report terminal unknown/ : /report_tool_not_invoked/);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'report-parent'); assert.equal(history[0].outcome, 'executed');
    assert.equal(history[0].workCycleId, 'cycle'); assert.equal(history[0].error?.code, reportUnknown ? 'result_unknown' : undefined);
    assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).lastFireOutcome, 'executed');
    assert.deepEqual((await new WorkCycleStore(storage.paths).getRecord('cycle'))?.planIds, ['plan']);
    assert.equal(closes.length, 2); assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
    assert.equal(submits.length, 2);
  }
});

test('W5 0655 Always-On failed fallback report write preserves original error and uncertain plan refuses replay', async () => {
  const home = await directory('ao-report-write-failure-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Local', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const original = new Error('original fallback report write failure'); let writes = 0;
  storage.reportStore.writeReport = async () => { writes++; throw original; };
  const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides(); const submits: string[] = [], closes: string[] = [];
  const fire = new DiscoveryFire({ ...storage, projectKey, config: defaultAlwaysOnConfig(), now: () => now, uuid: () => 'unused',
    runContexts: contexts, sessionOverrides: overrides, workspaceRegistry: new WorkspaceProviderRegistry(),
    gateway: { async *submitTurn(input) { submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
      async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } } });
  await assert.rejects(fire.rerunPlan({ runId: 'write-parent', planId: 'plan', startedAt: now }), error => error === original);
  assert.equal(writes, 1); assert.deepEqual(submits, ['write-parent.execute', 'write-parent.report']);
  assert.deepEqual(contexts.list(), []); assert.equal(closes.length, 2); assert.ok(closes.every(key => overrides.get(key) === undefined));
  const cold = await new DiscoveryPlanStore(storage.paths).getRecord('plan'); assert.equal(cold?.status, 'executing'); assert.equal(cold?.workCycleId, 'cycle');
  assert.equal(existsSync(storage.paths.runHistoryFile), false);
  const refused = await fire.rerunPlan({ runId: 'forbidden-retry', planId: 'plan', startedAt: now });
  assert.equal(refused.outcome, 'result_unknown'); assert.equal(refused.error?.code, 'result_unknown');
  assert.equal(writes, 1); assert.equal(submits.length, 2);
});

test('W5 0705 Always-On phase close failures release registrations and retain original successful report history', async () => {
  const home = await directory('ao-close-refusal-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original local plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Local', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides(); const submits: string[] = [], closes: string[] = [];
  const reportTool = createAlwaysOnReportTool({ runContexts: contexts, now: () => now });
  const original = new Error('original injected session close failure');
  const fire = new DiscoveryFire({ ...storage, projectKey, config: defaultAlwaysOnConfig(), now: () => now, uuid: () => 'unused',
    runContexts: contexts, sessionOverrides: overrides, workspaceRegistry: new WorkspaceProviderRegistry(),
    gateway: { async *submitTurn(input) {
      submits.push(input.runId!);
      if (input.runId === 'close-parent.report') await reportTool.execute({ content: '# Original report\n\n## Notes\nClose failure fixture.' }, { sessionId: input.sessionKey } as never);
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() {}, async closeSession(input) {
      closes.push(input.sessionKey); assert.equal(contexts.get(input.sessionKey), undefined); assert.equal(overrides.get(input.sessionKey), undefined); throw original;
    } } });
  const result = await fire.rerunPlan({ runId: 'close-parent', planId: 'plan', startedAt: now });
  assert.equal(result.outcome, 'executed'); assert.equal(result.error, undefined);
  assert.deepEqual(submits, ['close-parent.execute', 'close-parent.report']); assert.equal(closes.length, 2); assert.equal(new Set(closes).size, 2);
  assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
  const cold = await new DiscoveryPlanStore(storage.paths).getRecord('plan'); assert.equal(cold?.status, 'completed'); assert.equal(cold?.workCycleId, 'cycle');
  assert.match(await readFile(join(storage.paths.reportsDir, 'close-parent.md'), 'utf8'), /runId: close-parent/);
  const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.equal(history.length, 1); assert.equal(history[0].runId, 'close-parent'); assert.equal(history[0].outcome, 'executed');
  assert.equal(history[0].error, undefined); assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).lastRunId, 'close-parent');
});

test('W5 0705 Always-On terminal persistence failures preserve original error and expose exact partial commit boundary', async () => {
  for (const boundary of ['plan', 'state', 'history'] as const) {
    const home = await directory(`ao-terminal-${boundary}-`); const projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original terminal plan');
    await storage.planStore.upsert({ id: 'plan', title: 'Local', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    const original = new Error(`original terminal ${boundary} refusal`); const order: string[] = [];
    const update = storage.planStore.updateStatus.bind(storage.planStore);
    storage.planStore.updateStatus = async (id, change) => {
      if (change.status === 'completed_no_report') { order.push('plan'); if (boundary === 'plan') throw original; }
      return update(id, change);
    };
    const complete = storage.stateStore.markFireCompleted.bind(storage.stateStore);
    storage.stateStore.markFireCompleted = async input => { order.push('state'); if (boundary === 'state') throw original; return complete(input); };
    storage.reportStore.appendHistory = async () => { order.push('history'); throw original; };
    const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides(); const submits: string[] = [], closes: string[] = [];
    const fire = new DiscoveryFire({ ...storage, projectKey, config: defaultAlwaysOnConfig(), now: () => now, uuid: () => 'unused',
      runContexts: contexts, sessionOverrides: overrides, workspaceRegistry: new WorkspaceProviderRegistry(),
      gateway: { async *submitTurn(input) { submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
        async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } } });
    await assert.rejects(fire.rerunPlan({ runId: 'terminal-parent', planId: 'plan', startedAt: now }), error => error === original);
    assert.deepEqual(order, boundary === 'plan' ? ['plan'] : boundary === 'state' ? ['plan', 'state'] : ['plan', 'state', 'history']);
    assert.deepEqual(submits, ['terminal-parent.execute', 'terminal-parent.report']); assert.equal(closes.length, 2);
    assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
    const cold = await new DiscoveryPlanStore(storage.paths).getRecord('plan'); assert.equal(cold?.workCycleId, 'cycle');
    assert.equal(cold?.status, boundary === 'plan' ? 'executing' : 'completed_no_report');
    const state = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(state.lastRunId, boundary === 'history' ? 'terminal-parent' : undefined);
    assert.equal(state.lastFireOutcome, boundary === 'history' ? 'executed' : undefined);
    assert.match(await readFile(join(storage.paths.reportsDir, 'terminal-parent.md'), 'utf8'), /runId: terminal-parent/);
    assert.equal(existsSync(storage.paths.runHistoryFile), false);
    assert.deepEqual((await new WorkCycleStore(storage.paths).getRecord('cycle'))?.planIds, ['plan']);
    if (boundary === 'plan') {
      const refused = await fire.rerunPlan({ runId: 'forbidden', planId: 'plan', startedAt: now });
      assert.equal(refused.outcome, 'result_unknown'); assert.equal(submits.length, 2); assert.deepEqual(order, ['plan']);
    }
  }
});

test('W5 0705 native Cron and Always-On manifests preserve scoped owners and reject unsatisfied declared dependencies', async () => {
  const home = await directory('automation-manifest-'); const projectKey = join(home, 'project');
  const cronStore = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  let borrowedDisposals = 0; Object.assign(cronStore, { dispose() { borrowedDisposals++; } });
  const runtimes = [
    { runtime: createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey: join(projectKey, 'child', '..'), skipToolCreation: true }),
      id: 'CronControlPort', implementation: 'CronRuntime', ports: ['CronProjectStorageProvider'],
      methods: ['createTask', 'updateTask', 'deleteTask', 'stopTask', 'start', 'stop'], entities: ['cron.task', 'cron.run'] },
    { runtime: createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store: cronStore, skipToolCreation: true }),
      id: 'CronControlPort', implementation: 'CronRuntime', ports: ['CronTaskStorePort'],
      methods: ['createTask', 'updateTask', 'deleteTask', 'stopTask', 'start', 'stop'], entities: ['cron.task', 'cron.run'] },
    { runtime: createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, skipToolCreation: true }),
      id: 'AlwaysOnControlPort', implementation: 'AlwaysOnRuntime',
      ports: ['AlwaysOnProjectStorageProvider', 'SessionCatalogPort', 'SessionTranscriptReaderPort'],
      methods: ['applyCycle', 'rerunPlan', 'abortRun', 'start', 'stop'], entities: ['always-on.phase'] },
  ];
  try {
    for (const { runtime, id, implementation, ports, methods, entities } of runtimes) {
      const records = runtime.moduleAssembly; const owner = records.find(record => record.moduleId === id)!;
      assert.equal(owner.instanceId, `${id}:${projectKey}`); assert.equal(owner.implementationId, implementation);
      assert.equal(owner.contract, id); assert.equal(owner.contractVersion, 'host-structural-1');
      assert.deepEqual(owner.scope, { kind: 'project', id: projectKey }); assert.equal(owner.instancePolicy, 'single'); assert.equal(owner.owner, id);
      assert.deepEqual(owner.provides, [{ port: id, version: 'host-structural-1', methods, capabilities: [] }]);
      assert.deepEqual(owner.requires.map(dependency => dependency.port), ports);
      assert.deepEqual(owner.observation.entities, entities); assert.equal(owner.observation.producer, id);
      assert.match(owner.observation.queryScope, /process_local/); assert.match(owner.observation.gaps, /absent sink/);
      assert.equal(owner.state.length, 1); assert.equal(owner.state[0].kind, 'authority'); assert.ok(owner.state[0].persistenceOwner);
      assert.deepEqual(Object.keys(owner.lifecycle).sort(), ['activate', 'dispose', 'drain', 'ready', 'rollback', 'stopAccepting']);
      for (const key of ['requiredCapabilities', 'optionalCapabilities', 'safetyCapabilities', 'alternatives'] as const) assert.deepEqual(owner[key], []);
      for (const dependency of owner.requires) {
        const borrowed = records.find(record => record.instanceId === dependency.providerId)!;
        assert.equal(borrowed.moduleId, dependency.port); assert.equal(borrowed.instancePolicy, 'parallel');
        assert.equal(borrowed.contractVersion, dependency.version); assert.deepEqual(borrowed.scope, owner.scope);
        assert.deepEqual(borrowed.provides[0].methods, dependency.methods); assert.deepEqual(borrowed.provides[0].capabilities, []);
        assert.match(borrowed.owner, /original injecting owner retains disposal/); assert.match(borrowed.lifecycle.dispose, /never disposed/);
        assert.ok(records.indexOf(borrowed) < records.indexOf(owner));
        assert.throws(() => validateModuleAssembly(records.filter(record => record !== borrowed)), /Unsatisfied module dependency/);
      }
      assert.ok(Object.isFrozen(records)); assert.ok(Object.isFrozen(owner.requires)); assert.ok(Object.isFrozen(owner.provides[0].methods));
      for (const change of ['version', 'method', 'required', 'safety'] as const) {
        const copy = structuredClone(records) as any[]; const selected = copy.find(record => record.moduleId === id);
        if (change === 'version') selected.requires[0].version = 'unsupported-local-version';
        else if (change === 'method') selected.requires[0].methods.push('missingLocalMethod');
        else selected[change === 'required' ? 'requiredCapabilities' : 'safetyCapabilities'].push({
          providerId: selected.requires[0].providerId, port: selected.requires[0].port, capability: 'unavailable-local-capability' });
        assert.throws(() => validateModuleAssembly(copy), /Unsatisfied module dependency|Missing required or safety capability/);
      }
      const optional = structuredClone(records) as any[]; const selected = optional.find(record => record.moduleId === id);
      selected.optionalCapabilities.push({ providerId: 'absent-local-provider', port: 'LocalOptionalPort', capability: 'absent', defaultBehavior: 'original local behavior' });
      assert.equal(validateModuleAssembly(optional).length, records.length);
      assert.equal(owner.requires[0].version, 'host-structural-1');
    }
  } finally { for (const { runtime } of runtimes) await runtime.stop(); }
  assert.equal(borrowedDisposals, 0);
});

test('W5 0705 automation invalid consumed methods refuse before provider acquisition and Gateway binding remains usable', async () => {
  const home = await directory('automation-dependency-refusal-'); const projectKey = join(home, 'project');
  for (const create of [
    (provider: any) => createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, cronStorageProvider: provider, skipToolCreation: true }),
    (provider: any) => createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, alwaysOnStorageProvider: provider, skipToolCreation: true }),
  ]) assert.throws(() => create({}), /requires method create/);
  let acquisitions = 0;
  const provider = { create() { acquisitions++; throw new Error('must not acquire'); } };
  assert.throws(() => createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, skipToolCreation: true,
    alwaysOnStorageProvider: provider, sessionCatalog: {} as never }), /SessionCatalogPort requires method list/);
  assert.throws(() => createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, skipToolCreation: true,
    alwaysOnStorageProvider: provider, sessionTranscriptReader: { read() {} } as never }), /SessionTranscriptReaderPort requires method readUserPromptDigest/);
  assert.equal(acquisitions, 0);
  const methods = ['listTasks', 'putTask', 'updateTask', 'deleteTask', 'appendRun', 'listRuns', 'appendRunEvent'];
  for (const missing of methods) {
    const store = Object.fromEntries(methods.filter(method => method !== missing).map(method => [method, async () => []]));
    assert.throws(() => createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store: store as never, skipToolCreation: true }),
      error => error instanceof TypeError && error.message === `CronTaskStorePort requires method ${missing}.`);
  }
  for (const runtime of [createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, skipToolCreation: true }),
    createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, skipToolCreation: true })]) {
    let unexpectedCalls = 0;
    const gateway = { async *submitTurn() { unexpectedCalls++; }, async abortTurn() { unexpectedCalls++; }, async closeSession() { unexpectedCalls++; } };
    for (const missing of ['submitTurn', 'abortTurn', 'closeSession'] as const) {
      const invalid = { ...gateway, [missing]: undefined };
      assert.throws(() => runtime.bindAgentGateway(invalid as never), error => error instanceof TypeError && error.message.endsWith(`requires method ${missing}.`));
    }
    runtime.bindAgentGateway(gateway);
    assert.throws(() => runtime.bindAgentGateway(gateway), /already called/);
    await runtime.stop(); assert.equal(unexpectedCalls, 0);
  }
});

test('W5 0503 selected runtime assembly rejects missing facade methods before binding', async () => {
  const home = await directory('assembly-'); const projectKey = join(home, 'project');
  const cron = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, skipToolCreation: true });
  const ao = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, skipToolCreation: true });
  for (const runtime of [cron, ao]) {
    assert.ok(runtime.moduleAssembly.some(record => record.scope.id === projectKey && record.contractVersion === 'host-structural-1'));
    assert.throws(() => runtime.bindAgentGateway({ submitTurn: async function* () {} } as never), /requires method abortTurn/);
    runtime.bindAgentGateway({ async *submitTurn() {}, async abortTurn() {}, async closeSession() {} });
    await runtime.stop();
  }
});

test('W5 0503 public cron update tool preserves original error and overrides caller project scope', async () => {
  const original = new Error('selected control failed'); let received: unknown;
  const tool = createCronUpdateTool({ async updateTask(input) { received = input; throw original; } } as never);
  const input = { taskId: 'task', expectedRevision: 1, message: 'Updated', projectKey: '/foreign',
    schedule: { type: 'once' as const, runAt: now.toISOString() } };
  await assert.rejects(tool.execute(input, { cwd: '/selected' } as never), error => error === original);
  assert.equal((received as { projectKey: string }).projectKey, '/selected');
});

test('W5 0503 cron future task enum must not normalize to schedulable state', async () => {
  const home = await directory('enum-'); const paths = resolveCronPaths({ pilotHome: home, projectKey: join(home, 'project') });
  const original = JSON.stringify({ schemaVersion: 1, tasks: [task(paths.projectKey, { status: 'future-status' as never })] });
  await mkdir(dirname(paths.tasksFile), { recursive: true }); await writeFile(paths.tasksFile, original);
  const outcome = await new CronTaskStore(paths).listTasks().then(tasks => tasks[0]?.status, () => 'rejected');
  assert.notEqual(outcome, 'scheduled', 'Unknown future task status must not become admitted scheduled work');
  assert.equal(await readFile(paths.tasksFile, 'utf8'), original);
});

test('W5 0503 four-phase discovery creates real snapshot and commits original plan cycle report identities', async () => {
  const home = await directory('four-phase-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  await writeFile(join(projectKey, 'original.txt'), 'original fixture\n');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const runContexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
  const workspaceRegistry = new WorkspaceProviderRegistry();
  workspaceRegistry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 }));
  const planTool = createAlwaysOnDiscoveryPlanTool({ runContexts, now: () => now });
  const workspaceTool = createAlwaysOnWorkspaceTool({ runContexts });
  const reportTool = createAlwaysOnReportTool({ runContexts, now: () => now });
  const sink = new RuntimeEntityStore(); const submits: string[] = [], closes: string[] = [];
  const content = `# Four phase plan\n> Always-On Discovery Plan\n> id: four-plan\n> sourceRunId: four-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: four-local\n\n## Summary\nChange a local snapshot fixture.\n\n## Rationale\nVerify the complete local phase composition.\n\n## Context Signals\n- The fixture requires a change.\n\n## Proposed Change\nAdd one result file in the snapshot.\n\n## Execution Steps\n1. Add the result file.\n\n## Verification\n- Read the result file.\n`;
  let serial = 0, workspace = '';
  const fire = new DiscoveryFire({ ...storage, config: defaultAlwaysOnConfig(), projectKey, runContexts, sessionOverrides: overrides,
    workspaceRegistry, sessionCatalog: { async list() { return []; } }, entityObservationSink: sink,
    uuid: () => `four-${++serial}`, now: () => now, gateway: { async *submitTurn(input) {
      submits.push(input.runId!); const context = runContexts.get(input.sessionKey); assert.equal(context?.runId, 'four-parent');
      if (input.runId === 'four-parent.discovery') {
        await planTool.execute({ title: 'Four phase plan', summary: 'Local snapshot', rationale: 'Local', dedupeKey: 'four-local', content }, { sessionId: input.sessionKey } as never);
      } else if (input.runId === 'four-parent.workspace') {
        const prepared = await workspaceTool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never);
        workspace = prepared.data!.cwd; assert.notEqual(workspace, projectKey);
        assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original fixture\n');
      } else if (input.runId === 'four-parent.execute') {
        assert.equal(overrides.get(input.sessionKey)?.cwd, workspace);
        const plan = await new DiscoveryPlanStore(storage.paths).getRecord('four-plan'); assert.equal(plan?.status, 'executing');
        const cycle = await new WorkCycleStore(storage.paths).getRecord(plan!.workCycleId!);
        assert.deepEqual(cycle?.planIds, ['four-plan']); await writeFile(join(workspace, 'result.txt'), 'local result\n');
      } else {
        assert.equal(input.runId, 'four-parent.report');
        await reportTool.execute({ content: '# Four phase report\n\n## Notes\nLocal fixture completed.' }, { sessionId: input.sessionKey } as never);
      }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } } });
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, fire, leases: new ChannelLeaseRegistry(() => now),
    uuid: () => 'four-parent', now: () => now, logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
  try {
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' });
    assert.deepEqual(submits, ['four-parent.discovery', 'four-parent.workspace', 'four-parent.execute', 'four-parent.report']);
    assert.equal(closes.length, 4); assert.equal(new Set(closes).size, 4); assert.deepEqual(runContexts.list(), []);
    assert.ok(closes.every(sessionId => overrides.get(sessionId) === undefined)); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    const state = await new DiscoveryStateStore(storage.paths).read(now); assert.equal(state.todayRunCount, 1); assert.equal(state.lastFireOutcome, 'executed');
    const plan = await new DiscoveryPlanStore(storage.paths).getRecord('four-plan'); assert.equal(plan?.status, 'completed');
    assert.equal(state.activeWorkCycleId, plan?.workCycleId); assert.equal((await new WorkCycleStore(storage.paths).readIndex()).cycles.length, 1);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'four-parent'); assert.equal(history[0].planId, 'four-plan');
    assert.equal(history[0].workCycleId, plan?.workCycleId); assert.equal(history[0].workspace.handle, workspace);
    assert.equal(existsSync(join(projectKey, 'result.txt')), false); assert.equal(await readFile(join(workspace, 'result.txt'), 'utf8'), 'local result\n');
    assert.match(await readFile(join(storage.paths.reportsDir, 'four-parent.md'), 'utf8'), /planId: four-plan/);
    const observed = closes.flatMap(sessionId => sink.query({ projectId: projectKey, sessionId }).records);
    assert.deepEqual(observed.map(record => (record.data.entityChange as any).entity.id).sort(), submits.slice().sort());
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'cooldown' }); assert.equal(submits.length, 4);
  } finally { await scheduler.stop(); }
});

test('W5 0503 Always-On failed execution claim cleans registered context before returning original error', async () => {
  const home = await directory('ao-claim-fail-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'existing'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Local plan\nPerform local action.');
  await storage.planStore.upsert({ id: 'plan', title: 'Local', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const original = new Error('injected execution claim persistence failure');
  const updateStatus = storage.planStore.updateStatus.bind(storage.planStore);
  storage.planStore.updateStatus = async (id, update) => {
    if (update.status === 'executing') throw original;
    return updateStatus(id, update);
  };
  const overrides = new SessionConfigOverrides(); const runContexts = new AlwaysOnRunContextRegistry(); let submits = 0;
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'claim-parent', sessionOverrides: overrides, runContexts, skipToolCreation: true,
    alwaysOnStorageProvider: { create: () => storage } });
  runtime.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() {}, async closeSession() {} });
  try {
    await assert.rejects(runtime.rerunPlan({ projectKey, planId: 'plan' }), error => error === original);
    assert.equal(submits, 0);
    assert.deepEqual(runContexts.list(), [], 'Rejected claim must release its exact phase context');
    assert.equal(overrides.get(DiscoveryFire.deriveExecutionSessionKey(projectKey, 'claim-parent')), undefined);
  } finally { await runtime.stop(); }
});

test('W5 0633 Always-On second cycle claim failure releases original phase after persisted executing status', async () => {
  const home = await directory('ao-second-claim-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'existing'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original plan\nLocal action.');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const original = new Error('original second cycle claim failure'); let claims = 0, submits = 0;
  storage.cycleStore.addPlan = async () => { claims++; throw original; };
  const overrides = new SessionConfigOverrides(); const runContexts = new AlwaysOnRunContextRegistry(); const closes: string[] = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'second-parent', sessionOverrides: overrides, runContexts, skipToolCreation: true,
    alwaysOnStorageProvider: { create: () => storage } });
  runtime.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    await assert.rejects(runtime.rerunPlan({ projectKey, planId: 'plan' }), error => error === original);
    assert.equal(claims, 1); assert.equal(submits, 0); assert.deepEqual(runContexts.list(), []);
    const sessionKey = DiscoveryFire.deriveExecutionSessionKey(projectKey, 'second-parent');
    assert.equal(overrides.get(sessionKey), undefined); assert.deepEqual(closes, [sessionKey]);
    const persisted = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
    assert.equal(persisted?.status, 'executing'); assert.equal(persisted?.workCycleId, 'cycle');
    assert.deepEqual((await new WorkCycleStore(storage.paths).getRecord('cycle'))?.planIds, []);
    assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'result_unknown');
    assert.equal(claims, 1); assert.equal(submits, 0);
  } finally { await runtime.stop(); }
});

test('W5 0633 Always-On discovery plan index prelude error cleans original registration before dispatch', async () => {
  const home = await directory('ao-index-prelude-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const runContexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
  const original = new Error('original plan index prelude failure'); let reads = 0, submits = 0; const closes: string[] = [];
  storage.planStore.readIndex = async () => { reads++; throw original; };
  const fire = new DiscoveryFire({ ...storage, config: defaultAlwaysOnConfig(), projectKey, runContexts,
    workspaceRegistry: new WorkspaceProviderRegistry(), sessionOverrides: overrides, uuid: () => 'index-event', now: () => now,
    sessionCatalog: { async list() { return []; } }, gateway: { async *submitTurn() { submits++; }, async abortTurn() {},
      async closeSession(input) { closes.push(input.sessionKey); } } });
  await assert.rejects(fire.run({ runId: 'index-parent', startedAt: now }), error => error === original);
  assert.equal(reads, 1); assert.equal(submits, 0); assert.deepEqual(runContexts.list(), []);
  const sessionKey = DiscoveryFire.deriveDiscoverySessionKey(projectKey, 'index-parent');
  assert.equal(overrides.get(sessionKey), undefined); assert.deepEqual(closes, [sessionKey]);
  assert.equal(existsSync(storage.paths.runHistoryFile), false);
});

test('W5 0633 full discovery execution claim failures retain original snapshot and release exact phase ownership', async () => {
  for (const failedClaim of ['plan', 'cycle']) {
    const home = await directory('ao-discovery-claim-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
    await writeFile(join(projectKey, 'original.txt'), 'original fixture\n');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
    const registry = new WorkspaceProviderRegistry(); registry.add(new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 }));
    const planTool = createAlwaysOnDiscoveryPlanTool({ runContexts: contexts, now: () => now });
    const workspaceTool = createAlwaysOnWorkspaceTool({ runContexts: contexts });
    const original = new Error('original discovery ' + failedClaim + ' claim failure');
    const update = storage.planStore.updateStatus.bind(storage.planStore); let claims = 0;
    storage.planStore.updateStatus = async (id, patch) => {
      if (failedClaim === 'plan' && patch.status === 'executing') { claims++; throw original; }
      return update(id, patch);
    };
    if (failedClaim === 'cycle') storage.cycleStore.addPlan = async () => { claims++; throw original; };
    const submits: string[] = [], closes: string[] = []; let workspace = '';
    const content = `# Claim plan\n> Always-On Discovery Plan\n> id: claim-plan\n> sourceRunId: discovery-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: claim-local\n\n## Summary\nLocal action.\n\n## Rationale\nCheck claim boundary.\n\n## Context Signals\n- Local fixture.\n\n## Proposed Change\nAdd local file.\n\n## Execution Steps\n1. Add file.\n\n## Verification\n- Read file.\n`;
    const fire = new DiscoveryFire({ ...storage, config: defaultAlwaysOnConfig(), projectKey, runContexts: contexts,
      workspaceRegistry: registry, sessionOverrides: overrides, now: () => now, uuid: () => 'discovery-cycle',
      sessionCatalog: { async list() { return []; } }, gateway: { async *submitTurn(input) {
        submits.push(input.runId!);
        if (input.runId === 'discovery-parent.discovery') {
          await planTool.execute({ title: 'Claim plan', summary: 'Local', rationale: 'Local', dedupeKey: 'claim-local', content }, { sessionId: input.sessionKey } as never);
        } else {
          assert.equal(input.runId, 'discovery-parent.workspace');
          workspace = (await workspaceTool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never)).data!.cwd;
        }
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() { assert.fail('No admitted execution to abort'); }, async closeSession(input) { closes.push(input.sessionKey); } } });
    await assert.rejects(fire.run({ runId: 'discovery-parent', startedAt: now }), error => error === original);
    assert.equal(claims, 1); assert.deepEqual(submits, ['discovery-parent.discovery', 'discovery-parent.workspace']);
    assert.deepEqual(contexts.list(), []); assert.equal(closes.length, 3); assert.equal(new Set(closes).size, 3);
    assert.ok(closes.every(key => overrides.get(key) === undefined));
    assert.ok(closes.includes(DiscoveryFire.deriveExecutionSessionKey(projectKey, 'discovery-parent')));
    assert.equal(await readFile(join(projectKey, 'original.txt'), 'utf8'), 'original fixture\n');
    assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original fixture\n');
    const plan = await new DiscoveryPlanStore(storage.paths).getRecord('claim-plan');
    assert.equal(plan?.status, failedClaim === 'plan' ? 'ready' : 'executing');
    const cycles = (await new WorkCycleStore(storage.paths).readIndex()).cycles;
    assert.equal(cycles.length, 1); assert.deepEqual(cycles[0].planIds, []);
    assert.equal(existsSync(storage.paths.runHistoryFile), false);
  }
});

test('W5 0503 Always-On incompatible indexes refuse mutations without rewriting original files', async () => {
  const home = await directory('ao-incompatible-'); const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  for (const original of ['{broken-json', JSON.stringify({ schemaVersion: 999, plans: [], cycles: [], future: 'retain' })]) {
    for (const path of [paths.stateFile, paths.planIndexFile, paths.cycleIndexFile]) {
      await mkdir(dirname(path), { recursive: true }); await writeFile(path, original);
    }
    await assert.rejects(new DiscoveryStateStore(paths).markFireStarted('forbidden', now), /Invalid|Unsupported/);
    await assert.rejects(new DiscoveryPlanStore(paths).updateStatus('plan', { status: 'ready' }), /Invalid|Unsupported/);
    await assert.rejects(new WorkCycleStore(paths).updateStatus('cycle', 'active', now), /Invalid|Unsupported/);
    for (const path of [paths.stateFile, paths.planIndexFile, paths.cycleIndexFile]) assert.equal(await readFile(path, 'utf8'), original);
  }
});

test('W5 0503 goal and plan-todo failed commits stay invisible then share queryable original session facts', async () => {
  const events = new InMemorySessionEventStore(); const sessionId = 'shared-session'; const turnId = 'shared-turn';
  await events.append(sessionId, turnId, { type: 'turn_started' });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const transcript = new InMemoryTranscriptWriter({ eventStore: events });
  const originalRecord = transcript.recordSessionEvent.bind(transcript); const failure = new Error('injected transcript refusal');
  let fail = true, writes = 0;
  transcript.recordSessionEvent = async (...args) => { writes++; if (fail) throw failure; return originalRecord(...args); };
  const sink = new RuntimeEntityStore(); const observation = new RuntimeObservation({ projectId: '/local', sessionId }, sink);
  const goal = createNativeGoalRuntime({ sessionId, transcript, projections, observation, uuid: () => 'shared' }).forSession(sessionId);
  const todo = createNativePlanTodoRuntime({ sessionId, transcript, projections, observation }).forSession(sessionId);
  try {
    const initialTodo = structuredClone(todo.getSnapshot());
    await assert.rejects(goal.create('Local objective', { turnId }), error => error === failure);
    await assert.rejects(todo.markPlanApproved('# Local plan', { turnId }), error => error === failure);
    assert.deepEqual(goal.getSnapshot(), { goal: null, revision: 0 }); assert.deepEqual(todo.getSnapshot(), initialTodo);
    assert.deepEqual(sink.query({ projectId: '/local', sessionId }).records, []);
    fail = false;
    await goal.create('Local objective', { turnId }); await todo.markPlanApproved('# Local plan', { turnId });
    await Promise.all([
      todo.writeTodos([{ id: 'one', content: 'First', status: 'pending' }], { turnId, merge: true }),
      todo.writeTodos([{ id: 'two', content: 'Second', status: 'pending' }], { turnId, merge: true }),
    ]);
    assert.deepEqual(todo.getSnapshot().todos.map(item => item.id), ['one', 'two']);
    const competing = await Promise.allSettled([
      goal.update({ action: 'pause', expectedRevision: 1, turnId }),
      goal.update({ action: 'complete', expectedRevision: 1, turnId }),
    ]);
    assert.equal(competing.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(goal.getSnapshot().revision, 2);
    const before = writes; const records = sink.query({ projectId: '/local', sessionId }).records;
    assert.equal(records.length, 5);
    assert.deepEqual([...new Set(records.map(record => (record.data.entityChange as any).entity.type))].sort(), ['goal', 'plan-todo']);
    assert.ok(records.every(record => record.correlation.sessionId === sessionId && record.correlation.turnId === turnId));
    assert.deepEqual(sink.query({ projectId: '/local', sessionId }).records, records);
    goal.getSnapshot(); todo.getSnapshot(); assert.equal(writes, before);
    const entries = (await events.read()).entries;
    const restoredEvents = new InMemorySessionEventStore(); restoredEvents.restore(entries);
    const restoredProjections = new SessionProjectionDriver({ runtime: restoredEvents, registry: createDefaultSessionProjectionRegistry(), entries, checkpoint: projections.checkpoint() });
    try {
      const restoredTranscript = new InMemoryTranscriptWriter({ eventStore: restoredEvents });
      assert.deepEqual(createNativeGoalRuntime({ sessionId, transcript: restoredTranscript, projections: restoredProjections }).forSession(sessionId).getSnapshot(), goal.getSnapshot());
      assert.deepEqual(createNativePlanTodoRuntime({ sessionId, transcript: restoredTranscript, projections: restoredProjections }).forSession(sessionId).getSnapshot(), todo.getSnapshot());
    } finally { restoredProjections.dispose(); }
  } finally { projections.dispose(); }
});

test('W5 0503 workflow original committed events feed shared sink and restored queries never execute again', async () => {
  const directoryPath = await directory('workflow-query-'); const store = new JsonlWorkflowEventStore({ directory: directoryPath });
  const sink = new RuntimeEntityStore(); const observation = new RuntimeObservation({ projectId: '/local', sessionId: 'workflow-session' }, sink);
  let effects = 0;
  const adapter = { async execute() { effects++; return { outcome: 'completed' as const, output: { original: true } }; } };
  const run = await WorkflowRun.create({ runId: 'original-workflow', ownerId: 'local-owner', definition: { id: 'local', version: '1', steps: [{ id: 'step' }] },
    input: { requested: true }, eventStore: store, adapter, observation });
  try {
    await run.start(); const records = sink.query({ projectId: '/local', sessionId: 'workflow-session' }).records;
    assert.equal(records.length, 5); assert.ok(records.every(record => record.correlation.runId === 'original-workflow'));
    assert.deepEqual(records.map(record => (record.data.entityChange as any).action), ['run_created', 'run_started', 'step_started', 'step_completed', 'run_completed']);
    const restored = await WorkflowRun.restore({ runId: 'original-workflow', ownerId: 'local-owner', eventStore: new JsonlWorkflowEventStore({ directory: directoryPath }), adapter, observation });
    try {
      assert.deepEqual(restored.getSnapshot(), run.getSnapshot()); await restored.start();
      assert.equal(effects, 1); assert.deepEqual(sink.query({ projectId: '/local', sessionId: 'workflow-session' }).records, records);
      assert.equal((await store.read('original-workflow')).length, 5);
    } finally { await restored.dispose(); }
  } finally { await run.dispose(); }
});

test('W5 0503 actual killed cron process recovers original claim once without replaying admitted effect', async () => {
  const home = await directory('killed-cron-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); await new CronTaskStore(paths).putTask(task(projectKey));
  const runtimeUrl = new URL('../../src/cron/runtime/CronRuntime.ts', import.meta.url).href;
  const configUrl = new URL('../../src/cron/config/parseCronConfig.ts', import.meta.url).href;
  const code = `
    const { createCronRuntime } = await import(${JSON.stringify(runtimeUrl)});
    const { defaultCronConfig } = await import(${JSON.stringify(configUrl)});
    const runtime = createCronRuntime({config: defaultCronConfig(), pilotHome: ${JSON.stringify(home)},
      projectKey: ${JSON.stringify(projectKey)}, now: () => new Date(${JSON.stringify(now.toISOString())}), uuid: () => 'killed-original', skipToolCreation: true});
    runtime.bindAgentGateway({ async *submitTurn() {
      process.send({ admitted: true }); await new Promise(() => {});
    }, async abortTurn() {}, async closeSession() {} });
    setInterval(() => {}, 1000); await runtime.runTickOnce();
  `;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code],
    { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let output = ''; child.stdout.on('data', data => { output += data; }); child.stderr.on('data', data => { output += data; });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const message = await Promise.race([
      once(child, 'message'),
      once(child, 'exit').then(result => { throw new Error('Child exited before claim: ' + JSON.stringify(result) + output); }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Claim handshake timed out: ' + output)), 5000); }),
    ]);
    clearTimeout(timer); assert.deepEqual(message[0], { admitted: true });
    assert.equal((await new CronTaskStore(paths).getTask('task'))?.status, 'running');
    const exited = once(child, 'exit'); assert.equal(child.kill('SIGKILL'), true);
    const [exitCode, signal] = await exited; assert.equal(exitCode, null); assert.equal(signal, 'SIGKILL');
    let submits = 0;
    for (let generation = 0; generation < 2; generation++) {
      const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now, skipToolCreation: true });
      runtime.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() {}, async closeSession() {} });
      try { await runtime.start(); await runtime.runTickOnce(); }
      finally { await runtime.stop(); }
    }
    const history = await new CronTaskStore(paths).listRuns(); assert.equal(history.length, 1);
    assert.equal(history[0].runId, 'killed-original'); assert.equal(history[0].outcome, 'result_unknown');
    assert.equal((await new CronTaskStore(paths).getTask('task'))?.status, 'result_unknown'); assert.equal(submits, 0);
    await writeFile(join(home, 'child.log'), output);
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited; }
  }
});

test('W5 0503 task durable admission completion and cold query preserve exact identity without spawning again', async () => {
  const home = await directory('task-query-'); const filePath = join(home, 'snapshot.json');
  const sink = new RuntimeEntityStore(); const sessionId = 'task-session'; let starts = 0, completions = 0;
  let finish!: (value: { exitCode: number; exitSignal: null }) => void;
  const exit = new Promise<{ exitCode: number; exitSignal: null }>(resolve => { finish = resolve; });
  const runtime = new BackgroundTaskRuntime({ projectId: '/local', entityObservationSink: sink,
    diskSpillDir: home, snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath }),
    shell: { async start(input) {
      starts++; const disk = JSON.parse(await readFile(filePath, 'utf8'));
      assert.equal(disk.tasks[0].task.status, 'pending'); assert.equal(disk.tasks[0].task.sessionId, sessionId);
      input.onStdout?.('local output\n'); return { pid: 123, exit, terminate() { assert.fail('Completed fixture must not terminate'); } };
    } }, onCompletion() { completions++; } });
  const created = await runtime.start({ sessionId, agentId: 'local-agent', command: 'fixture-only', cwd: home });
  finish({ exitCode: 0, exitSignal: null });
  try {
    const waited = await runtime.wait(created.taskId); assert.equal(waited?.task.status, 'completed'); assert.equal(completions, 1);
    assert.equal(runtime.get(created.taskId, { sessionId: 'other' }), undefined);
    assert.equal(runtime.getOutput(created.taskId, 0).content, 'local output\n');
    const before = sink.query({ projectId: '/local', sessionId }).records;
    assert.ok(before.length >= 3); assert.ok(before.every(record => (record.data.entityChange as any).entity.id === created.taskId));
    await runtime.dispose();
    const cold = new BackgroundTaskRuntime({ projectId: '/local', entityObservationSink: sink, diskSpillDir: home,
      snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath }), shell: { async start() { starts++; assert.fail('Cold query must not spawn'); } } });
    try {
      assert.equal(cold.get(created.taskId)?.status, 'completed'); assert.equal(cold.get(created.taskId)?.sessionId, sessionId);
      assert.equal(cold.getOutput(created.taskId, 0).content, 'local output\n');
      const afterRestore = sink.query({ projectId: '/local', sessionId }).records;
      assert.equal((afterRestore.at(-1)?.data.entityChange as any).action, 'restored');
      cold.list(); await cold.wait(created.taskId);
      assert.deepEqual(sink.query({ projectId: '/local', sessionId }).records, afterRestore); assert.equal(starts, 1); assert.equal(completions, 1);
    } finally { await cold.dispose(); }
  } finally { await runtime.dispose(); }
});

test('W5 0503 task incompatible snapshot refuses construction without replacing original evidence', async () => {
  const home = await directory('task-invalid-'); const filePath = join(home, 'snapshot.json');
  for (const original of ['{broken-json', JSON.stringify({ version: 999, tasks: [], future: 'retain' })]) {
    await writeFile(filePath, original);
    assert.throws(() => new JsonFileBackgroundTaskSnapshotStore({ filePath }), /valid JSON|unsupported schema/);
    assert.equal(await readFile(filePath, 'utf8'), original);
  }
});

test('W5 0503 Always-On discovery prelude failure releases context and override without Gateway admission', async () => {
  const home = await directory('ao-prelude-fail-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const runContexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
  const original = new Error('injected catalog failure'); let submits = 0;
  const fire = new DiscoveryFire({ ...storage, config: defaultAlwaysOnConfig(), projectKey, runContexts,
    workspaceRegistry: new WorkspaceProviderRegistry(), sessionOverrides: overrides, uuid: () => 'event', now: () => now,
    sessionCatalog: { async list() { throw original; } }, gateway: { async *submitTurn() { submits++; }, async abortTurn() {}, async closeSession() {} } });
  try {
    await assert.rejects(fire.run({ runId: 'prelude-parent', startedAt: now }), error => error === original);
    assert.equal(submits, 0);
    assert.deepEqual(runContexts.list(), [], 'Prelude failure must release discovery registration before returning');
    assert.equal(overrides.get(DiscoveryFire.deriveDiscoverySessionKey(projectKey, 'prelude-parent')), undefined);
  } finally {
    for (const context of runContexts.list()) { runContexts.unregister(context.sessionKey); overrides.delete(context.sessionKey); }
  }
});

test('W5 0503 actual killed Always-On execution refuses replay of original unfinished plan', async () => {
  const home = await directory('killed-ao-'); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'existing'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('original-plan', '# Local plan\nPerform local action.');
  await storage.planStore.upsert({ id: 'original-plan', title: 'Local', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const runtimeUrl = new URL('../../src/always-on/runtime/AlwaysOnRuntime.ts', import.meta.url).href;
  const configUrl = new URL('../../src/always-on/config/parseAlwaysOnConfig.ts', import.meta.url).href;
  const code = `
    const { createAlwaysOnRuntime } = await import(${JSON.stringify(runtimeUrl)});
    const { defaultAlwaysOnConfig } = await import(${JSON.stringify(configUrl)});
    const runtime = createAlwaysOnRuntime({config: defaultAlwaysOnConfig(), pilotHome: ${JSON.stringify(home)},
      projectKey: ${JSON.stringify(projectKey)}, now: () => new Date(${JSON.stringify(now.toISOString())}), uuid: () => 'killed-ao-parent', skipToolCreation: true});
    runtime.bindAgentGateway({ async *submitTurn(input) {
      process.send({ admitted: input.runId }); await new Promise(() => {});
    }, async abortTurn() {}, async closeSession() {} });
    setInterval(() => {}, 1000); await runtime.rerunPlan({projectKey: ${JSON.stringify(projectKey)}, planId: 'original-plan'});
  `;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code],
    { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let output = ''; child.stdout.on('data', data => { output += data; }); child.stderr.on('data', data => { output += data; });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const message = await Promise.race([
      once(child, 'message'),
      once(child, 'exit').then(result => { throw new Error('Child exited before admission: ' + JSON.stringify(result) + output); }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Admission handshake timed out: ' + output)), 5000); }),
    ]);
    clearTimeout(timer); assert.deepEqual(message[0], { admitted: 'killed-ao-parent.execute' });
    assert.equal((await storage.planStore.getRecord('original-plan'))?.status, 'executing');
    const exited = once(child, 'exit'); assert.equal(child.kill('SIGKILL'), true);
    const [exitCode, signal] = await exited; assert.equal(exitCode, null); assert.equal(signal, 'SIGKILL');
    let submits = 0;
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
      now: () => now, uuid: () => 'new-parent', skipToolCreation: true });
    runtime.bindAgentGateway({ async *submitTurn() { submits++; }, async abortTurn() {}, async closeSession() {} });
    try {
      await runtime.start();
      const result = await runtime.rerunPlan({ projectKey, planId: 'original-plan' });
      assert.equal(result.error?.code, 'result_unknown');
      assert.equal(submits, 0, 'Unfinished original execution must be reconciled before dispatching another effect');
    } finally { await runtime.stop(); }
    await writeFile(join(home, 'child.log'), output);
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited; }
  }
});

test('W5 0503 Always-On legacy migration does not rewrite future-version state or plans', async () => {
  const home = await directory('ao-future-migration-'); const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const workspace = join(home, 'workspace'); await mkdir(workspace);
  const originalState = JSON.stringify({ schemaVersion: 999, currentWorkspace: { runId: 'original', cwd: workspace, strategy: 'snapshot-copy', metadata: {} }, future: 'retain' });
  const originalPlans = JSON.stringify({ schemaVersion: 999, plans: [{ id: 'plan', workspace: { cwd: workspace } }], future: 'retain' });
  await mkdir(dirname(paths.stateFile), { recursive: true }); await mkdir(dirname(paths.planIndexFile), { recursive: true });
  await writeFile(paths.stateFile, originalState); await writeFile(paths.planIndexFile, originalPlans);
  await new WorkCycleStore(paths).migrateFromLegacy().catch(() => undefined);
  assert.equal(await readFile(paths.stateFile, 'utf8'), originalState, 'Unsupported state must remain untouched');
  assert.equal(await readFile(paths.planIndexFile, 'utf8'), originalPlans, 'Unsupported plans must remain untouched');
});

test('W5 0503 Always-On partial migration resumes missing state linkage on next cold attempt', async () => {
  const home = await directory('ao-partial-migration-'); const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const workspace = join(home, 'workspace'); await mkdir(workspace);
  await put(paths.stateFile, { ...defaultDiscoveryState(now), currentWorkspace: { runId: 'original', cwd: workspace, strategy: 'snapshot-copy', metadata: {} } });
  await put(paths.planIndexFile, { schemaVersion: 1, plans: [{ id: 'plan', status: 'ready', workspace: { cwd: workspace } }] });
  const originalWrite = fs.promises.writeFile; let injected = 0;
  fs.promises.writeFile = (async (path: any, ...args: any[]) => {
    if (String(path) === paths.stateFile) { injected++; throw Object.assign(new Error('injected migration state write failure'), { code: 'EIO' }); }
    return (originalWrite as any)(path, ...args);
  }) as typeof originalWrite; syncBuiltinESMExports();
  try { await new WorkCycleStore(paths).migrateFromLegacy(); }
  finally { fs.promises.writeFile = originalWrite; syncBuiltinESMExports(); }
  assert.equal(injected, 1); assert.equal((await new WorkCycleStore(paths).readIndex()).cycles.length, 1);
  await new WorkCycleStore(paths).migrateFromLegacy();
  const state = await new DiscoveryStateStore(paths).read(now);
  const cycle = (await new WorkCycleStore(paths).readIndex()).cycles[0];
  assert.equal(state.activeWorkCycleId, cycle.id, 'Cold retry must repair unfinished linkage to its original cycle');
  assert.equal(state.currentWorkspace, undefined);
  assert.equal((await new DiscoveryPlanStore(paths).getRecord('plan'))?.workCycleId, cycle.id);
});

test('W5 0503 parsed budget and project settings reach scheduler admission before any fire', async () => {
  const home = await directory('config-consumer-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey }); let calls = 0;
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
    fire: { async run() { calls++; return { outcome: 'executed' }; } } as never,
    uuid: () => 'forbidden', now: () => now, logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
  try { assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' }); assert.equal(calls, 0); }
  finally { await scheduler.stop(); }
  const cronConfig = parseCronConfig({ enabled: false }, [])!;
  const runtime = createCronRuntime({ config: cronConfig, pilotHome: home, projectKey, skipToolCreation: true });
  try { await assert.rejects(runtime.createTask({ projectKey, message: 'No admission', schedule: { type: 'delay', amount: 1, unit: 'hour' } }), /disabled/); }
  finally { await runtime.stop(); }
});

test('W5 0650 parsed cron concurrency and timezone reach native defer and original admitted run', async () => {
  const home = await directory('cron-config-consumer-'); const projectKey = join(home, 'project');
  const diagnostics: any[] = []; const config = parseCronConfig({ maxConcurrentRuns: 2, timezone: 'Asia/Shanghai', runTimeoutMinutes: 3 }, diagnostics)!;
  assert.deepEqual(diagnostics, []); let active = 2, clock = now, entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const submitted: string[] = []; const runtime = createCronRuntime({ config, pilotHome: home, projectKey, now: () => clock,
    uuid: () => 'config-task', activeRunCount: () => active, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) { submitted.push(input.runId!); entered(); await gate;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() {}, async closeSession() {} });
  try {
    const created = await runtime.createTask({ projectKey, message: 'Original config', schedule: { type: 'delay', amount: 1, unit: 'minute' } });
    assert.equal(created.task.timezone, 'Asia/Shanghai'); assert.equal(created.task.schedule.type, 'once');
    const store = new CronTaskStore(runtime.paths); clock = new Date(now.getTime() + 60_000);
    await runtime.runTickOnce(); assert.deepEqual(submitted, []);
    const deferred = await store.getTask('config-task'); assert.equal(deferred?.revision, 1);
    assert.equal(deferred?.nextRunAt, new Date(clock.getTime() + 60_000).toISOString());
    assert.equal(deferred?.timezone, 'Asia/Shanghai'); assert.equal(deferred?.status, 'scheduled');
    active = 1; clock = new Date(clock.getTime() + 60_000); await runtime.runTickOnce(); await began;
    assert.equal(submitted.length, 1); assert.equal(runtime.getActiveRunCount(), 1);
    release(); await runtime.stop(); const history = await store.listRuns();
    assert.equal(history.length, 1); assert.equal(history[0].taskId, 'config-task'); assert.equal(history[0].runId, submitted[0]);
  } finally { release(); await runtime.stop(); }
});

test('W5 0650 parsed Always-On recent lease stale cutoff and cooldown reach real scheduler gates', async () => {
  const home = await directory('ao-config-gates-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const diagnostics: any[] = []; const config = parseAlwaysOnConfig({ trigger: { recentUserMsgMinutes: 2,
    heartbeatStaleSeconds: 30, cooldownMinutes: 3, dailyBudget: 4 }, projects: { [projectKey]: { enabled: true } } }, diagnostics)!;
  assert.deepEqual(diagnostics, []); let clock = now, fires = 0;
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const leases = new ChannelLeaseRegistry(() => clock); leases.set({ projectKey, channelKey: 'local', writerId: 'original',
    sessionKey: 'original-session', agentBusy: false, lastUserMsgAt: new Date(now.getTime() - 60_000).toISOString() });
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases, now: () => clock, uuid: () => 'config-parent',
    logger: { info() {}, warn() {} }, isSessionInFlight: () => false, fire: { async run() { fires++; return { outcome: 'executed' }; } } as never });
  try {
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'recent_user_msg' });
    assert.equal(fires, 0); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    clock = new Date(now.getTime() + 31_000); assert.deepEqual(leases.listFresh({ projectKey, staleSeconds: 30, now: clock }), []);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' }); assert.equal(fires, 1);
    const state = await storage.stateStore.read(clock); assert.equal(state.todayRunCount, 1); assert.equal(state.lastFireStartedAt, clock.toISOString());
    await put(storage.paths.stateFile, { ...state, lastFireCompletedAt: clock.toISOString() });
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'cooldown' }); assert.equal(fires, 1);
    clock = new Date(clock.getTime() + 3 * 60_000);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' }); assert.equal(fires, 2);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
  } finally { await scheduler.stop(); }
});

test('W5 0705 parsed Always-On language reaches original discovery request and normalized disabled project blocks admission', async () => {
  for (const language of ['en', 'zh-CN'] as const) {
    const home = await directory('ao-language-consumer-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
    const diagnostics: any[] = [];
    const config = parseAlwaysOnConfig({ language, projects: { [join(projectKey, 'child', '..')]: { enabled: true } } }, diagnostics)!;
    assert.deepEqual(diagnostics, []); assert.deepEqual(Object.keys(config.projects), [projectKey]);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides(); let requests = 0;
    const fire = new DiscoveryFire({ ...storage, projectKey, config, runContexts: contexts, sessionOverrides: overrides,
      workspaceRegistry: new WorkspaceProviderRegistry(), sessionCatalog: { async list() { return []; } }, now: () => now, uuid: () => 'unused',
      gateway: { async *submitTurn(input) {
        requests++; assert.equal(input.runId, 'language-parent.discovery'); assert.ok(input.message.includes(projectKey));
        assert.equal(input.message.startsWith('You are running an autonomous Always-On discovery'), language === 'en');
        assert.equal(/[^\x00-\x7F]/.test(input.message.split('\n')[0]), language === 'zh-CN');
        assert.equal(contexts.get(input.sessionKey)?.runId, 'language-parent'); assert.equal(overrides.get(input.sessionKey)?.cwd, projectKey);
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() {}, async closeSession() {} } });
    const result = await fire.run({ runId: 'language-parent', startedAt: now }); assert.equal(result.outcome, 'no_plan');
    assert.equal(requests, 1); assert.deepEqual(contexts.list(), []);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'language-parent');
    const disabled = parseAlwaysOnConfig({ projects: { [join(projectKey, 'child', '..')]: { enabled: false } } }, [])!;
    const scheduler = new DiscoveryScheduler({ ...storage, config: disabled, projectKey, leases: new ChannelLeaseRegistry(() => now),
      fire: { async run() { assert.fail('Disabled normalized project must not dispatch'); } } as never,
      uuid: () => 'forbidden', now: () => now, logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
    try { assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' }); }
    finally { await scheduler.stop(); }
    assert.equal(requests, 1); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
  }
});

test('W5 0705 parsed Always-On daily budget survives cold scheduler and resets only at UTC day boundary', async () => {
  const home = await directory('ao-budget-rollover-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0 }, projects: { [projectKey]: { enabled: true } } }, [])!;
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey }); let clock = now, fires = 0;
  const create = () => new DiscoveryScheduler({ ...createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey }),
    config, projectKey, leases: new ChannelLeaseRegistry(() => clock), now: () => clock, uuid: () => `budget-${fires + 1}`,
    logger: { info() {}, warn() {} }, isSessionInFlight: () => false,
    fire: { async run() { fires++; return { outcome: 'executed' }; } } as never });
  const first = create(); try {
    assert.deepEqual(await first.runTickOnce(), { outcome: 'fired' });
    assert.deepEqual(await first.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
  } finally { await first.stop(); }
  assert.equal(fires, 1); const original = await readFile(storage.paths.stateFile, 'utf8');
  const cold = create(); try {
    clock = new Date(now.getTime() + 86_400_000 - 1);
    assert.deepEqual(await cold.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
    assert.equal(await readFile(storage.paths.stateFile, 'utf8'), original);
    clock = new Date(now.getTime() + 86_400_000);
    assert.deepEqual(await cold.runTickOnce(), { outcome: 'fired' }); assert.equal(fires, 2);
    const state = await new DiscoveryStateStore(storage.paths).read(clock);
    assert.equal(state.todayKey, '2026-10-24'); assert.equal(state.todayRunCount, 1); assert.equal(state.lastRunId, 'budget-2');
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.deepEqual(await cold.runTickOnce(), { outcome: 'blocked', reason: 'daily_budget' });
  } finally { await cold.stop(); }
});

test('W5 0705 parsed Always-On tick interval reaches real scheduler timer with minimum clamp and one admission', async () => {
  for (const [minutes, expectedMs] of [[0.02, 1200], [0.001, 1000]]) {
    const home = await directory('ao-tick-config-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
    const config = parseAlwaysOnConfig({ trigger: { tickIntervalMinutes: minutes }, projects: { [projectKey]: { enabled: true } } }, [])!;
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    let entered!: () => void, release!: () => void, calls = 0;
    const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
    const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
      fire: { async run() { calls++; entered(); await gate; return { outcome: 'executed' }; } } as never,
      uuid: () => 'interval-parent', now: () => now, logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
    const originalSet = globalThis.setTimeout; const scheduled: number[] = [];
    globalThis.setTimeout = ((callback: any, delay: any, ...args: any[]) => {
      scheduled.push(delay); return originalSet(callback, delay, ...args);
    }) as typeof setTimeout;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await scheduler.start(); await scheduler.start(); assert.deepEqual(scheduled, [expectedMs]); assert.equal(calls, 0);
      globalThis.setTimeout = originalSet;
      await Promise.race([began, new Promise<never>((_, reject) => { timeout = originalSet(() => reject(new Error('Configured scheduler timer did not fire')), 4000); })]);
      clearTimeout(timeout); assert.equal(calls, 1);
      assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).lastRunId, 'interval-parent');
      let stopped = false; const stop = scheduler.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      release(); await stop; assert.equal(stopped, true); assert.equal(calls, 1);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
    } finally { globalThis.setTimeout = originalSet; clearTimeout(timeout); release(); await scheduler.stop(); }
  }
});

test('W5 0705 parsed preferred channel selects exact idle lease with explicit missing preference fallback and busy refusal', () => {
  const projectKey = '/w5/preferred-project';
  const config = parseAlwaysOnConfig({ trigger: { preferChannel: 'preferred-local', recentUserMsgMinutes: 0 },
    projects: { [projectKey]: { enabled: true } } }, [])!;
  const registry = new ChannelLeaseRegistry(() => now);
  registry.set({ projectKey: '/foreign', channelKey: 'preferred-local', writerId: 'foreign', sessionKey: 'foreign', agentBusy: true });
  const first = registry.set({ projectKey, channelKey: 'first-local', writerId: 'first', sessionKey: 'first-session', agentBusy: false });
  const preferred = registry.set({ projectKey, channelKey: 'preferred-local', writerId: 'original', sessionKey: 'preferred-session', agentBusy: false });
  const leases = registry.listFresh({ projectKey, staleSeconds: config.trigger.heartbeatStaleSeconds });
  const evaluate = () => evaluateAlwaysOnDiscoveryGates({ projectKey, config, state: defaultDiscoveryState(now), leases, now, projectExists: true, lockHeld: false });
  const selected = evaluate(); assert.equal(selected.ok, true); if (selected.ok) assert.equal(selected.lease, preferred);
  config.trigger.preferChannel = 'missing-local'; const fallback = evaluate();
  assert.equal(fallback.ok, true); if (fallback.ok) assert.equal(fallback.lease, first);
  registry.markBusy({ projectKey, channelKey: 'first-local', writerId: 'first' });
  assert.deepEqual(evaluate(), { ok: false, reason: 'agent_busy' });
  assert.equal(preferred.sessionKey, 'preferred-session'); assert.equal(preferred.writerId, 'original');
  assert.equal(registry.list().length, 3);
});

test('W5 0655 parsed cron timeout reaches original Gateway request and unknown overrides forced failure', async () => {
  for (const uncertain of [false, true]) {
    const home = await directory('cron-timeout-consumer-'); const projectKey = join(home, 'project');
    const config = parseCronConfig({ runTimeoutMinutes: 3 }, [])!;
    const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths);
    await store.putTask(task(projectKey)); const submitted: any[] = [], deliveries: any[] = [], closes: string[] = [];
    let delivered!: () => void; const completed = new Promise<void>(resolve => { delivered = resolve; });
    const runtime = createCronRuntime({ config, pilotHome: home, projectKey, now: () => now, uuid: () => 'timeout-run',
      skipToolCreation: true, onResultDelivery: result => { deliveries.push(result); delivered(); } });
    runtime.bindAgentGateway({ async *submitTurn(input) {
      submitted.push(input);
      yield { type: 'error', code: 'turn_timeout', message: 'original deadline reached' };
      if (uncertain) yield { type: 'error', code: 'result_unknown', message: 'original terminal cannot be confirmed' };
      else yield { type: 'turn_completed', usage: {}, resultType: 'error', finishReason: 'timeout', errors: [{ code: 'turn_timeout', message: 'original deadline reached' }] };
    }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      await runtime.runTickOnce(); await completed; await runtime.stop();
      assert.equal(submitted.length, 1); assert.equal(submitted[0].timeoutMs, 180_000);
      assert.equal(submitted[0].runId, 'timeout-run'); assert.equal(submitted[0].sessionKey, 'cron:task');
      assert.equal(submitted[0].projectKey, projectKey); assert.equal(submitted[0].message, 'Local proof');
      const records = await new CronTaskStore(paths).listRuns(); assert.equal(records.length, 1);
      assert.equal(records[0].runId, 'timeout-run'); assert.equal(records[0].taskId, 'task');
      assert.equal(records[0].outcome, uncertain ? 'result_unknown' : 'failed');
      assert.deepEqual(records[0].error, uncertain ? { code: 'result_unknown', message: 'original terminal cannot be confirmed' }
        : { code: 'cron_run_timeout', message: 'original deadline reached' });
      assert.equal(deliveries.length, 1); assert.equal(deliveries[0].runId, 'timeout-run');
      assert.equal(deliveries[0].outcome, records[0].outcome); assert.deepEqual(deliveries[0].error, records[0].error);
      const saved = await new CronTaskStore(paths).getTask('task');
      assert.equal(saved?.status, uncertain ? 'result_unknown' : undefined);
      assert.equal(runtime.getActiveRunCount(), 0); assert.ok(closes.includes('cron:task'));
    } finally { await runtime.stop(); }
  }
});

test('W5 0655 cron repeated unattended interaction aborts exact run once and advisory delivery failure preserves history', async () => {
  const home = await directory('cron-interaction-delivery-'); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths); await store.putTask(task(projectKey));
  const aborts: any[] = [], deliveries: any[] = []; const original = new Error('original delivery unavailable');
  let delivered!: () => void; const completed = new Promise<void>(resolve => { delivered = resolve; });
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'interaction-run', skipToolCreation: true, onResultDelivery: result => { deliveries.push(result); delivered(); throw original; } });
  runtime.bindAgentGateway({ async *submitTurn() {
    yield { type: 'permission_request', requestId: 'first', sessionId: 'cron:task' } as never;
    yield { type: 'elicitation_request', requestId: 'second', sessionId: 'cron:task' } as never;
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted_interaction' };
  }, async abortTurn(input) { aborts.push(input); }, async closeSession() {} });
  try {
    await runtime.runTickOnce(); await completed; await runtime.stop();
    assert.deepEqual(aborts.filter(input => input.reason === 'system:interaction_required'),
      [{ sessionKey: 'cron:task', runId: 'interaction-run', reason: 'system:interaction_required' }]);
    assert.ok(aborts.every(input => input.sessionKey === 'cron:task' && input.runId === 'interaction-run'
      && ['system:interaction_required', 'system:cron_shutdown'].includes(input.reason)));
    assert.ok(aborts.filter(input => input.reason === 'system:cron_shutdown').length <= 1);
    const records = await new CronTaskStore(paths).listRuns(); assert.equal(records.length, 1);
    assert.equal(records[0].runId, 'interaction-run'); assert.equal(records[0].outcome, 'failed');
    assert.equal(records[0].error?.code, 'cron_interaction_required');
    assert.equal(deliveries.length, 1); assert.deepEqual(deliveries[0].error, records[0].error);
    assert.equal(await store.getTask('task'), undefined); assert.equal(runtime.getActiveRunCount(), 0);
  } finally { await runtime.stop(); }
});

test('W5 0533 migration refuses future plan schema before cycle or state writes', async () => {
  const home = await directory('future-plan-only-'); const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const workspace = join(home, 'workspace'); await mkdir(workspace);
  await put(paths.stateFile, { ...defaultDiscoveryState(now), currentWorkspace: { runId: 'original', cwd: workspace, strategy: 'snapshot-copy', metadata: {} } });
  const stateBefore = await readFile(paths.stateFile, 'utf8');
  const plansBefore = JSON.stringify({ schemaVersion: 999, plans: [{ id: 'original', workspace: { cwd: workspace } }], future: 'retain' });
  await mkdir(dirname(paths.planIndexFile), { recursive: true }); await writeFile(paths.planIndexFile, plansBefore);
  await assert.rejects(new WorkCycleStore(paths).migrateFromLegacy(), /Unsupported/);
  assert.equal(await readFile(paths.stateFile, 'utf8'), stateBefore);
  assert.equal(await readFile(paths.planIndexFile, 'utf8'), plansBefore);
  assert.equal(existsSync(paths.cycleIndexFile), false);
});

test('W5 0533 migration resumes failed plan linkage after state already committed', async () => {
  const home = await directory('partial-plan-'); const projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }); const workspace = join(home, 'workspace'); await mkdir(workspace);
  await put(paths.stateFile, { ...defaultDiscoveryState(now), currentWorkspace: { runId: 'original', cwd: workspace, strategy: 'snapshot-copy', metadata: {} } });
  await put(paths.planIndexFile, { schemaVersion: 1, plans: [{ id: 'original', status: 'ready', workspace: { cwd: workspace } }] });
  const originalWrite = fs.promises.writeFile; let injected = 0;
  fs.promises.writeFile = (async (path: any, ...args: any[]) => {
    if (String(path) === paths.planIndexFile) { injected++; throw Object.assign(new Error('injected plan write failure'), { code: 'EIO' }); }
    return (originalWrite as any)(path, ...args);
  }) as typeof originalWrite; syncBuiltinESMExports();
  try { await new WorkCycleStore(paths).migrateFromLegacy(); }
  finally { fs.promises.writeFile = originalWrite; syncBuiltinESMExports(); }
  assert.equal(injected, 1);
  const cycle = (await new WorkCycleStore(paths).readIndex()).cycles[0];
  assert.equal((await new DiscoveryStateStore(paths).read(now)).activeWorkCycleId, cycle.id);
  assert.equal((await new DiscoveryPlanStore(paths).getRecord('original'))?.workCycleId, undefined);
  await new WorkCycleStore(paths).migrateFromLegacy();
  assert.equal((await new DiscoveryPlanStore(paths).getRecord('original'))?.workCycleId, cycle.id);
  assert.equal((await new WorkCycleStore(paths).readIndex()).cycles.length, 1);
  assert.equal(await new WorkCycleStore(paths).migrateFromLegacy(), undefined);
});

test('W5 0533 real scheduler timer stop drains admitted fire and prevents another timer effect', async () => {
  const home = await directory('timer-drain-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 0;
  config.projects[projectKey] = { enabled: true };
  let release!: () => void, entered!: () => void, calls = 0, stopped = false;
  const gate = new Promise<void>(resolve => { release = resolve; }); const began = new Promise<void>(resolve => { entered = resolve; });
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
    fire: { async run() { calls++; entered(); await gate; return { outcome: 'executed' }; } } as never,
    uuid: () => 'timer-original', now: () => now, logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await scheduler.start();
    await Promise.race([began, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Scheduler timer did not fire')), 4000); })]);
    clearTimeout(timer);
    const stopping = scheduler.stop().then(() => { stopped = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    assert.equal(existsSync(storage.paths.discoveryLockFile), true);
    release(); await stopping;
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    await new Promise(resolve => setTimeout(resolve, 1100)); assert.equal(calls, 1);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
  } finally { clearTimeout(timer); release(); await scheduler.stop(); }
});

test('W5 0533 separate process discovery lock blocks admission then admits once after owner release', async () => {
  const home = await directory('cross-process-lock-'); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const url = new URL('../../src/always-on/runtime/DiscoveryFire.ts', import.meta.url).href;
  const code = `const {acquireDiscoveryLock,releaseDiscoveryLock}=await import(${JSON.stringify(url)});
    const paths=${JSON.stringify(storage.paths)};
    if(!await acquireDiscoveryLock(paths,{pid:process.pid,runId:'original-owner',startedAt:new Date().toISOString()})) throw Error('lock refused');
    process.on('message',async()=>{await releaseDiscoveryLock(paths);process.exit(0)});process.send({locked:true});`;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let output = ''; child.stdout.on('data', value => { output += value; }); child.stderr.on('data', value => { output += value; });
  let timer: ReturnType<typeof setTimeout> | undefined; let calls = 0;
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const scheduler = new DiscoveryScheduler({ ...storage, config, projectKey, leases: new ChannelLeaseRegistry(() => now),
    fire: { async run() { calls++; return { outcome: 'executed' }; } } as never,
    uuid: () => 'parent-next', now: () => now, logger: { info() {}, warn() {} }, isSessionInFlight: () => false });
  try {
    const [message] = await Promise.race([once(child, 'message'), once(child, 'exit').then(() => { throw Error(output); }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('Lock handshake timeout: ' + output)), 5000); })]);
    clearTimeout(timer); assert.deepEqual(message, { locked: true });
    assert.equal((await scheduler.runTickOnce()).outcome, 'blocked'); assert.equal(calls, 0);
    assert.equal(await acquireDiscoveryLock(storage.paths, { pid: process.pid, runId: 'forbidden', startedAt: now.toISOString() }), false);
    const exited = once(child, 'exit'); child.send({ release: true }); assert.deepEqual(await exited, [0, null]);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' }); assert.equal(calls, 1);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
  } finally {
    clearTimeout(timer); await scheduler.stop();
    if (child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited; }
  }
});

test('W5 0533 killed SOP storage owner preserves state and residual transcript lock refuses new writer', async () => {
  const home = await directory('killed-sop-owner-'); const stateRoot = join(home, 'states'); const path = join(home, 'node.jsonl');
  const sopUrl = new URL('../../src/sop/staffdeck/SopStateStore.ts', import.meta.url).href;
  const persistenceUrl = new URL('../../src/session/persistence/JsonlSessionPersistence.ts', import.meta.url).href;
  const bundle = { sops: [{ id: 'local', name: 'Local', content: { start_node_id: 'node', nodes: [{ node_id: 'node', instruction: 'Local fixture', allowed_actions: [] }] } }] };
  const code = `const {SopStateStore}=await import(${JSON.stringify(sopUrl)});
    const {JsonlSessionPersistence}=await import(${JSON.stringify(persistenceUrl)});
    const store=new SopStateStore(${JSON.stringify(stateRoot)});const current=await store.loadOrCreate('original',${JSON.stringify(bundle)},'local');
    await store.replace('original',current.bundle,{...current.state,successful_tool_names:['local_success']},current.revision);
    await new JsonlSessionPersistence({path:${JSON.stringify(path)}}).acquireWriter();
    setInterval(()=>{},1000);process.send({persisted:true});`;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let output = ''; child.stdout.on('data', value => { output += value; }); child.stderr.on('data', value => { output += value; });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const [message] = await Promise.race([once(child, 'message'), once(child, 'exit').then(() => { throw Error(output); }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('SOP handshake timeout: ' + output)), 5000); })]);
    clearTimeout(timer); assert.deepEqual(message, { persisted: true });
    const lockBefore = await readFile(path + '.writer.lock', 'utf8'); assert.equal(JSON.parse(lockBefore).pid, child.pid);
    const exited = once(child, 'exit'); assert.equal(child.kill('SIGKILL'), true); assert.deepEqual(await exited, [null, 'SIGKILL']);
    const restored = await new SopStateStore(stateRoot).status('original');
    assert.deepEqual(restored?.state.successful_tool_names, ['local_success']);
    const replacement = new JsonlSessionPersistence({ path });
    try { await assert.rejects(replacement.acquireWriter(), /active or residual lock requires explicit owner cleanup/); }
    finally { await replacement.close(); }
    assert.equal(await readFile(path + '.writer.lock', 'utf8'), lockBefore);
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited; }
  }
});

test('W5 0533 skill import copy symlink scoped write and cold queries preserve files without executing helpers', async () => {
  const home = await directory('skills-native-'); const pilotHome = join(home, 'pilot'); const projectKey = join(home, 'project');
  const source = join(home, 'source'); await mkdir(join(source, 'scripts'), { recursive: true });
  const content = '---\nname: local-skill\ndescription: Local fixture\n---\n\n# Local\n';
  await writeFile(join(source, 'SKILL.md'), content);
  const marker = join(home, 'unexpected-effect');
  await writeFile(join(source, 'scripts', 'helper.sh'), '#!/bin/sh\nprintf unexpected > ' + JSON.stringify(marker) + '\n');
  const manager = new SkillManager({ pilotHome });
  const imported = await manager.import({ scope: 'project', projectKey, sourcePath: source, slug: 'copied', mode: 'copy' });
  assert.equal(imported.skillPath, join(projectKey, '.pilotdeck', 'skills', 'copied'));
  const linked = await manager.import({ scope: 'user', sourcePath: source, slug: 'linked', mode: 'symlink' });
  assert.equal((await fs.promises.lstat(linked.skillPath)).isSymbolicLink(), true);
  await manager.write({ scope: 'project', projectKey, slug: 'copied', content: content + 'Updated only copy.\n' });
  assert.equal(await readFile(join(source, 'SKILL.md'), 'utf8'), content);
  const before = await fs.promises.stat(join(imported.skillPath, 'SKILL.md'));
  const cold = new SkillManager({ pilotHome });
  assert.match((await cold.read({ scope: 'project', projectKey, slug: 'copied' })).content, /Updated only copy/);
  assert.equal((await cold.read({ scope: 'user', slug: 'linked' })).content, content);
  assert.equal((await cold.list({ projectKey, query: 'local-skill', scope: 'project' })).items[0]?.slug, 'copied');
  await cold.scan({ parentPath: join(projectKey, '.pilotdeck', 'skills') });
  assert.equal((await fs.promises.stat(join(imported.skillPath, 'SKILL.md'))).mtimeMs, before.mtimeMs);
  assert.equal(existsSync(marker), false);
  await cold.delete({ scope: 'user', slug: 'linked' });
  assert.equal(existsSync(linked.skillPath), false); assert.equal(await readFile(join(source, 'SKILL.md'), 'utf8'), content);
  await cold.delete({ scope: 'project', projectKey, slug: 'copied' }); assert.equal(existsSync(imported.skillPath), false);
});

test('W5 0533 skill migration dry run has no writes and cold repeat reports original destination conflict', async () => {
  const home = await directory('skills-migration-'); const pilotHome = join(home, 'pilot'); const sourceRoot = join(home, 'sources');
  const source = join(sourceRoot, 'original'); await mkdir(source, { recursive: true });
  const content = '---\nname: original\ndescription: Local migration\n---\n\n# Local\n';
  await writeFile(join(source, 'SKILL.md'), content);
  const options = { pilotHome, include: [] as never[], customSources: [sourceRoot] };
  const dry = await migrateSkillsToPilotDeck(options);
  assert.equal(dry.mode, 'dry-run'); assert.equal(dry.summary.would_migrate, 1); assert.equal(existsSync(pilotHome), false);
  assert.equal(dry.items[0].sourcePath, source);
  const executed = await migrateSkillsToPilotDeck({ ...options, execute: true });
  assert.equal(executed.summary.migrated, 1); assert.equal(executed.items[0].sourcePath, source);
  const target = executed.items[0].destinationPath!; assert.equal(target, dry.items[0].destinationPath);
  assert.equal(await readFile(join(target, 'SKILL.md'), 'utf8'), content);
  const before = await fs.promises.stat(join(target, 'SKILL.md'));
  const repeat = await migrateSkillsToPilotDeck({ ...options, execute: true });
  assert.equal(repeat.summary.conflict, 1); assert.equal(repeat.summary.migrated, 0);
  assert.equal((await fs.promises.stat(join(target, 'SKILL.md'))).mtimeMs, before.mtimeMs);
  assert.equal(await readFile(join(source, 'SKILL.md'), 'utf8'), content);
});

test('W5 0533 SOP committed revisions reach original shared sink and cold queries do not mutate state', async () => {
  const home = await directory('sop-observation-'); const sink = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ projectId: '/sop-local', sessionId: 'original' }, sink);
  const bundle = { sops: [{ id: 'local', content: { start_node_id: 'node', nodes: [{ node_id: 'node' }] } }] };
  const store = new SopStateStore(home);
  await observation.run(async () => {
    const initial = await store.loadOrCreate('original', bundle, 'local');
    await store.replace('original', bundle, { ...initial.state, status: 'active', successful_tool_names: ['local_tool'] }, initial.revision);
  });
  const committed = sink.query({ projectId: '/sop-local', sessionId: 'original' }).records;
  assert.equal(committed.length, 2);
  assert.ok(committed.every(record => isRuntimeRecord(record) && record.name === 'sop.state.persisted'
    && (record.data.entityChange as any).entity.id === 'original'));
  assert.deepEqual(committed.map(record => (record.data.entityChange as any).afterRevision), [1, 2]);
  const stateFile = join(home, Buffer.from('original').toString('base64url') + '.json');
  const bytes = await readFile(stateFile, 'utf8'); const before = (await fs.promises.stat(stateFile)).mtimeMs;
  const cold = new SopStateStore(home);
  await observation.run(async () => {
    assert.deepEqual((await cold.status('original'))?.state.successful_tool_names, ['local_tool']);
    await cold.modelContext('original');
  });
  assert.equal(await readFile(stateFile, 'utf8'), bytes); assert.equal((await fs.promises.stat(stateFile)).mtimeMs, before);
  assert.deepEqual(sink.query({ projectId: '/sop-local', sessionId: 'original' }).records, committed);
  const snapshot = JSON.parse(bytes);
  await observation.run(() => assert.rejects(cold.replace('original', bundle, { status: 'completed' }, snapshot.revision - 1), { code: 'SOP_REVISION_CONFLICT' }));
  assert.equal(await readFile(stateFile, 'utf8'), bytes);
  assert.deepEqual(sink.query({ projectId: '/sop-local', sessionId: 'original' }).records, committed);
});

test('W5 0533 plugin publish and retirement observations follow original generation and lease completion', async () => {
  const sink = new RuntimeEntityStore(); const observation = new RuntimeObservation({ projectId: '/plugin-local', sessionId: 'original' }, sink);
  const registry = new PluginRegistry(observation); let oldDisposals = 0, nextDisposals = 0;
  const old = { name: 'local', path: '/plugin-local/old', source: 'builtin' as const, manifest: { name: 'local', version: '1' }, async dispose() { oldDisposals++; } };
  const next = { ...old, path: '/plugin-local/new', manifest: { name: 'local', version: '2' }, async dispose() { nextDisposals++; } };
  registry.replaceAll([old]); const lease = registry.acquire();
  const replacement = registry.replaceAll([next]); let retired = false;
  const retiring = replacement.disposeRemoved().then(() => { retired = true; });
  try {
    await new Promise(resolve => setImmediate(resolve)); assert.equal(retired, false); assert.equal(oldDisposals, 0);
    assert.equal(lease.plugins[0], old); assert.equal(registry.list()[0], next);
    const before = sink.query({ projectId: '/plugin-local', sessionId: 'original' }).records;
    const published = before.filter(record => (record.data.entityChange as any).action === 'publish');
    assert.deepEqual(published.map(record => (record.data.entityChange as any).entity.id), ['1', '2']);
    assert.ok(!before.some(record => (record.data.entityChange as any).action === 'retire' && (record.data.entityChange as any).phase === 'confirmed'));
    await lease.release(); await retiring; assert.equal(oldDisposals, 1);
    const after = sink.query({ projectId: '/plugin-local', sessionId: 'original' }).records;
    assert.equal(after.filter(record => (record.data.entityChange as any).action === 'retire' && (record.data.entityChange as any).phase === 'confirmed').length, 1);
    registry.list(); assert.deepEqual(sink.query({ projectId: '/plugin-local', sessionId: 'original' }).records, after);
    await registry.dispose(); await registry.dispose(); assert.equal(nextDisposals, 1); assert.equal(oldDisposals, 1);
  } finally { await lease.release(); await registry.dispose(); }
});

test('W5 0533 managed installed SOP v4 restarts original database and rejects occupied endpoint without adoption', async () => {
  const home = await directory('managed-sop-');
  const python = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b/venv/bin/python';
  assert.equal(existsSync(python), true, 'Prepare isolated W5 installed package first');
  const probe = createServer(); await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = (probe.address() as { port: number }).port;
  const endpoint = 'http://127.0.0.1:' + port;
  const options = { endpoint, python, dataDirectory: home, token: 'w5-local-token', env: { ...process.env, PYTHONPATH: '/must-not-load-source' } };
  try { await assert.rejects(startLocalSopV4(options), error => (error as NodeJS.ErrnoException).code === 'EADDRINUSE'); }
  finally { await new Promise<void>(resolve => probe.close(() => resolve())); }
  assert.equal(existsSync(join(home, 'runtime.sqlite')), false);
  const request = async (path: string, body?: unknown) => {
    const response = await fetch(endpoint + path, { headers: { authorization: 'Bearer w5-local-token', 'content-type': 'application/json', 'x-sop-scope': 'w5-local' },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), signal: AbortSignal.timeout(3000) });
    const value = await response.json(); assert.equal(response.ok, true, JSON.stringify(value)); return value as any;
  };
  let managed = await startLocalSopV4(options);
  try {
    assert.equal((await request('/healthz')).contract, 'sop.lifecycle/v4');
    await request('/v4/definitions', { schema: 'sop.definition/v4', skill_id: 'local', version: '1', start_node_id: 'node',
      terminal_node_ids: ['node'], nodes: [{ node_id: 'node' }], edges: [] });
    const original = await request('/v4/runs', { requestId: 'original-request', sopId: 'local', version: '1' });
    const runId = original.runId; assert.equal(typeof runId, 'string');
    const before = await request('/v4/runs/' + runId);
    await managed.stop(); await managed.stop();
    await assert.rejects(fetch(endpoint + '/healthz', { signal: AbortSignal.timeout(500) }));
    managed = await startLocalSopV4(options);
    assert.deepEqual(await request('/v4/runs/' + runId), before);
    const repeated = await request('/v4/runs', { requestId: 'original-request', sopId: 'local', version: '1' });
    assert.equal(repeated.runId, runId);
    await assert.rejects(startLocalSopV4({ ...options, dataDirectory: join(home, 'forbidden-adoption') }), error => (error as NodeJS.ErrnoException).code === 'EADDRINUSE');
    assert.equal(existsSync(join(home, 'forbidden-adoption')), false);
  } finally { await managed.stop(); }
});

test('W5 0533 installed SOP Host retries committed original receipt once and cold query adds no effects', async () => {
  const home = await directory('installed-host-');
  const probe = createServer(); await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const endpoint = 'http://127.0.0.1:' + (probe.address() as { port: number }).port;
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const managed = await startLocalSopV4({ endpoint,
    python: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b/venv/bin/python',
    dataDirectory: home, token: 'w5-host-token', env: { ...process.env } });
  const client = new SopExecutionClient(endpoint, 'w5-host-token');
  let host: SopExecutionHost | undefined;
  try {
    await client.request('/v4/definitions', undefined, { schema: 'sop.definition/v4', skill_id: 'host-local', version: '1',
      start_node_id: 'node', terminal_node_ids: ['node'], nodes: [{ node_id: 'node' }], edges: [] });
    const { runId } = await client.call('run_sop', home, { requestId: 'original-host-request', sopId: 'host-local', version: '1' });
    const sink = new RuntimeEntityStore(); const observation = new RuntimeObservation({ projectId: home, sessionId: 'original-host' }, sink);
    const requests: unknown[] = []; const diagnostics: unknown[] = []; const calls: SopCall[] = [];
    let completed!: () => void; const submitted = new Promise<void>(resolve => { completed = resolve; });
    const request = client.request.bind(client);
    client.request = async <T>(path: string, scope?: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
      const value = await request<T>(path, scope, body, signal);
      if (path.endsWith('/submit')) {
        requests.push(structuredClone(body));
        if (requests.length === 1) throw Error('W5 response lost after original server commit');
        completed();
      }
      return value;
    };
    host = new SopExecutionHost(client, async call => { calls.push(call); return { status: 'completed', output: { original: true } }; },
      error => diagnostics.push(error), 1, 10000, () => observation);
    await host.start(); await submitted; const disposing = host.dispose(); assert.equal(host.dispose(), disposing); await disposing;
    assert.equal(calls.length, 1); assert.equal(calls[0].runId, runId);
    assert.equal(requests.length, 2); assert.deepEqual(requests[0], requests[1]);
    assert.equal((requests[0] as any).leaseToken, calls[0].lease.token);
    assert.equal((requests[0] as any).requestId, calls[0].id + ':' + calls[0].attempt + ':result');
    assert.deepEqual(diagnostics, []);
    const records = sink.query({ projectId: home, sessionId: 'original-host' }).records;
    assert.deepEqual(records.map(record => (record.data.entityChange as any).action), ['claimed', 'submitted']);
    assert.ok(records.every(record => record.correlation?.runId === runId && record.correlation?.operationId === calls[0].id));
    const cold = new SopExecutionClient(endpoint, 'w5-host-token');
    const status = await cold.call('sop_status', home, { runId }); assert.equal(status.status, 'completed');
    const results = await cold.call('sop_result', home, { runId });
    assert.deepEqual((results.items as any[])[0].output, { original: true });
    await cold.call('sop_events', home, { runId });
    await assert.rejects(cold.call('sop_status', 'other-scope', { runId }));
    assert.deepEqual(sink.query({ projectId: home, sessionId: 'original-host' }).records, records);
    assert.equal(calls.length, 1); assert.equal(requests.length, 2);
  } finally { await host?.dispose(); await managed.stop(); }
});

test('W5 0533 SOP Host readiness stop drains original startup and refuses late claim before effect', async () => {
  for (const stage of ['preflight', 'health'] as const) {
    let release!: () => void, entered!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { entered = resolve; });
    const paths: string[] = []; let effects = 0;
    const client = new SopExecutionClient('http://unused', 'local');
    client.preflight = async () => { paths.push('preflight'); if (stage === 'preflight') { entered(); await pending; } };
    client.request = async <T>(path: string): Promise<T> => {
      paths.push(path); assert.equal(path, '/healthz'); entered(); await pending; return { maxConcurrency: 1 } as T;
    };
    const host = new SopExecutionHost(client, async () => { effects++; return { status: 'completed' }; });
    const starting = host.start(); assert.equal(host.start(), starting); await ready;
    const disposal = host.dispose(); assert.equal(host.dispose(), disposal);
    let drained = false; void disposal.then(() => { drained = true; });
    try {
      await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false);
      await assert.rejects(host.start(), /stopped/);
    } finally { release(); await starting; await disposal; }
    assert.deepEqual(paths, stage === 'preflight' ? ['preflight'] : ['preflight', '/healthz']);
    assert.equal(effects, 0);
  }
});

test('W5 0533 SOP Host readiness failure preserves original error and structural manifest original borrowed owner', async () => {
  assert.throws(() => new SopExecutionHost({ preflight() {} } as any, async () => ({})), /requires method request/);
  for (const stage of ['preflight', 'health'] as const) {
    const original = Error('W5 original ' + stage); const paths: string[] = []; let effects = 0;
    const client = new SopExecutionClient('http://unused', 'local');
    client.preflight = async () => { paths.push('preflight'); if (stage === 'preflight') throw original; };
    client.request = async <T>(path: string): Promise<T> => { paths.push(path); throw original; };
    const host = new SopExecutionHost(client, async () => { effects++; return {}; });
    const manifest = host.moduleAssembly.find(record => record.moduleId === 'SopExecutionHost')!;
    const borrowed = host.moduleAssembly.find(record => record.moduleId === 'SopExecutionClient')!;
    assert.equal(manifest.implementationId, 'SopExecutionHost'); assert.equal(manifest.scope.kind, 'operation');
    assert.equal(manifest.contractVersion, 'host-structural-1');
    assert.deepEqual(manifest.provides[0].methods, ['start', 'dispose']);
    assert.equal(manifest.requires[0].providerId, borrowed.instanceId);
    assert.equal(borrowed.scope.id, manifest.scope.id); assert.match(borrowed.owner, /original injecting owner/);
    assert.equal(borrowed.lifecycle.dispose, 'never disposed by this consumer');
    const starting = host.start(); await assert.rejects(starting, error => error === original);
    assert.equal(host.start(), starting); await host.dispose(); assert.equal(effects, 0);
    assert.deepEqual(paths, stage === 'preflight' ? ['preflight'] : ['preflight', '/healthz']);
  }
});

test('W5 0533 SOP config consumer selects managed v4 original paths and refuses incompatible profiles before effects', async () => {
  const home = await directory('sop-config-'); const before = await readdir(home);
  const binding = { enabled: true, implementationId: 'portable-sop', contract: 'sop.lifecycle/v4', transport: 'sop-http-v4',
    endpoint: 'http://127.0.0.1:18991', credentialEnv: 'W5_SOP_TOKEN', localRuntime: { enabled: true, python: '/w5/prepared-python', dataDirectory: 'original-db' } };
  const diagnostics: any[] = []; const parsed = parseModulesConfig({ sop: binding }, home, diagnostics, {});
  assert.deepEqual(diagnostics, []); assert.equal(parsed?.sop?.contract, 'sop.lifecycle/v4');
  assert.equal(parsed?.sop?.hostAdapter, 'pilotdeck'); assert.equal(parsed?.sop?.manifestPath, '/healthz');
  assert.equal(parsed?.sop?.credentialEnv, 'W5_SOP_TOKEN'); assert.equal(parsed?.sop?.approval?.provider, 'disabled');
  assert.equal(parsed?.sop?.localRuntime?.dataDirectory, join(home, 'original-db'));
  assert.equal(parsed?.sop?.localRuntime?.maxConcurrency, 32); assert.equal(parsed?.sop?.localRuntime?.startupTimeoutMs, 10000);
  for (const changes of [{ transport: 'sop-http-v3' }, { implementationId: 'other' }, { contextMode: 'inherit' },
    { manifestPath: '/other' }, { credentialEnv: '' }, { approval: { provider: 'other' } },
    { endpoint: 'https://127.0.0.1:18991' }, { endpoint: 'http://localhost:18991' },
    { endpoint: 'http://127.0.0.1:18991/path' }, { localRuntime: { enabled: true, python: '/w5/python', maxConcurrency: 0 } }]) {
    const errors: any[] = []; const rejected = parseModulesConfig({ sop: { ...binding, ...changes } }, home, errors, {});
    assert.equal(rejected?.sop, undefined, JSON.stringify(changes)); assert.ok(errors.some(error => error.severity === 'fatal'));
  }
  const disabledErrors: any[] = [];
  assert.equal(parseModulesConfig({ sop: { enabled: false } }, home, disabledErrors, { PILOTDECK_SOP_V4_ENDPOINT: binding.endpoint })?.sop, undefined);
  assert.ok(disabledErrors.some(error => error.code === 'SOP_V4_CONFIG_CONFLICT'));
  const v3Errors: any[] = [];
  const v3 = parseModulesConfig({ sop: { enabled: true, implementationId: 'portable-sop', contract: 'sop.lifecycle/v3',
    transport: 'sop-http-v3', hostAdapter: 'pilotdeck', endpoint: binding.endpoint, definitionsPath: 'definitions', defaultSopId: 'original' } }, home, v3Errors, {});
  assert.deepEqual(v3Errors, []); assert.equal(v3?.sop?.contract, 'sop.lifecycle/v3');
  assert.equal(v3?.sop?.definitionsPath, join(home, 'definitions'));
  assert.deepEqual(await readdir(home), before);
});

test('W5 0533 native goal controls preserve revision sequence and query remains read only across clear and recreate', async () => {
  const events = new InMemorySessionEventStore(); const sessionId = 'controls-session', turnId = 'controls-turn';
  await events.append(sessionId, turnId, { type: 'turn_started' });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const sink = new RuntimeEntityStore(); const observation = new RuntimeObservation({ projectId: '/goal-controls', sessionId }, sink);
  const runtime = createNativeGoalRuntime({ sessionId, transcript: new InMemoryTranscriptWriter({ eventStore: events }), projections, observation });
  const goal = runtime.forSession(sessionId);
  try {
    assert.throws(() => runtime.forSession('other'), /belongs to/);
    const initial = await goal.create('Original', { id: 'original', maxGoalRounds: 4, turnId }); assert.equal(initial.revision, 1);
    for (const [action, phase] of [['edit', 'active'], ['pause', 'paused'], ['resume', 'active'], ['block', 'blocked'], ['resume', 'active'], ['complete', 'complete']] as const) {
      const before = goal.getSnapshot();
      const next = await goal.update({ action, expectedRevision: before.revision, turnId,
        ...(action === 'edit' ? { objective: 'Edited' } : {}), ...(action === 'block' ? { blockedReason: 'local dependency' } : {}) });
      assert.equal(next?.phase, phase); assert.equal(next?.id, 'original'); assert.equal(next?.revision, before.revision + 1);
      assert.equal(next?.maxGoalRounds, 4); assert.equal(next?.blockedReason, action === 'block' ? 'local dependency' : undefined);
    }
    const committed = await events.read(); const records = sink.query({ projectId: '/goal-controls', sessionId }).records;
    await assert.rejects(goal.update({ action: 'clear', expectedRevision: 1, turnId }), /revision conflict/);
    goal.getSnapshot(); assert.deepEqual(await events.read(), committed);
    assert.deepEqual(sink.query({ projectId: '/goal-controls', sessionId }).records, records);
    await goal.update({ action: 'clear', expectedRevision: 7, turnId }); assert.equal(goal.getSnapshot().goal, null);
    const recreated = await goal.create('New original', { id: 'second', turnId }); assert.equal(recreated.revision, 9);
    const changes = sink.query({ projectId: '/goal-controls', sessionId }).records;
    assert.deepEqual(changes.map(record => (record.data.entityChange as any).afterRevision), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.equal((changes[7].data.entityChange as any).entity.id, 'original');
    assert.equal((changes[8].data.entityChange as any).entity.id, 'second');
  } finally { projections.dispose(); }
});

test('W5 0533 native todo controls gate effects before initialization and preserve original query counters', async () => {
  const events = new InMemorySessionEventStore(); const sessionId = 'todo-controls', turnId = 'todo-turn';
  await events.append(sessionId, turnId, { type: 'turn_started' });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const runtime = createNativePlanTodoRuntime({ sessionId, transcript: new InMemoryTranscriptWriter({ eventStore: events }), projections });
  const todo = runtime.forSession(sessionId);
  try {
    assert.throws(() => runtime.forSession('other'), /belongs to/);
    assert.equal(todo.buildPromptAddendum(), undefined);
    await todo.markPlanApproved('# Original', { turnId });
    assert.match(todo.blockingMessageFor('write_file', false)!, /not been initialized/);
    assert.equal(todo.blockingMessageFor('read_file', true), undefined); assert.equal(todo.blockingMessageFor('todo_write', false), undefined);
    assert.match(todo.buildPromptAddendum()!, /todo_write/);
    const before = await events.read(); await todo.markToolProgressChanged('write_file', { turnId });
    assert.deepEqual(await events.read(), before);
    await todo.recordTodoWrite('- [ ] Original', [{ id: 'original', content: 'Original', status: 'pending' }], { turnId, reason: 'Initialize' });
    assert.equal(todo.getSnapshot().requiresInitialization, false); assert.equal(todo.blockingMessageFor('write_file', false), undefined);
    await todo.writeTodos([{ id: 'original', content: 'Original', status: 'completed' }], { turnId, merge: true });
    assert.equal(todo.getSnapshot().todos[0].status, 'completed');
    for (let index = 0; index < 10; index++) await todo.markToolProgressChanged('write_file', { turnId });
    assert.equal(todo.getSnapshot().toolCallsSinceLastTodoWrite, 10); assert.match(todo.buildPromptAddendum()!, /10 tool calls/);
    const committed = await events.read(); const snapshot = structuredClone(todo.getSnapshot());
    await todo.markToolProgressChanged('todo_write', { turnId });
    todo.buildPromptAddendum(); todo.blockingMessageFor('write_file', false); todo.getSnapshot();
    assert.deepEqual(await events.read(), committed); assert.deepEqual(todo.getSnapshot(), snapshot);
  } finally { projections.dispose(); }
});

test('W5 0533 workflow durable pause and cancellation retain original owner and drain late admitted completion', async () => {
  const home = await directory('workflow-controls-'); const store = new JsonlWorkflowEventStore({ directory: home });
  let release!: () => void, entered!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const began = new Promise<void>(resolve => { entered = resolve; }); const executed: string[] = [];
  const definition = { id: 'local', version: '1', steps: [{ id: 'one' }, { id: 'two', dependsOn: ['one'] }] };
  const run = await WorkflowRun.create({ runId: 'paused-original', ownerId: 'original-owner', definition, input: { original: true }, eventStore: store,
    adapter: { async execute(step) { executed.push(step.id); if (step.id === 'one') { entered(); await gate; } return { outcome: 'completed' }; } } });
  try {
    const started = run.start(); await began; await run.pause(); release(); await started;
    assert.equal(run.getSnapshot().status, 'paused'); assert.deepEqual(executed, ['one']);
    const restored = await WorkflowRun.restore({ runId: 'paused-original', ownerId: 'original-owner', eventStore: new JsonlWorkflowEventStore({ directory: home }),
      adapter: { async execute(step) { executed.push(step.id); return { outcome: 'completed' }; } } });
    try { await restored.start(); assert.equal(restored.getSnapshot().status, 'completed'); assert.deepEqual(executed, ['one', 'two']); }
    finally { await restored.dispose(); }
    await assert.rejects(WorkflowRun.restore({ runId: 'paused-original', ownerId: 'other', eventStore: store,
      adapter: { async execute() { assert.fail('Wrong owner must not execute'); } } }), /different owner/);
  } finally { release(); await run.dispose(); }
  let finish!: () => void, admitted!: () => void; const pending = new Promise<void>(resolve => { finish = resolve; });
  const ready = new Promise<void>(resolve => { admitted = resolve; }); let abortObserved!: () => void;
  const aborted = new Promise<void>(resolve => { abortObserved = resolve; });
  const cancelled = await WorkflowRun.create({ runId: 'cancelled-original', ownerId: 'original-owner', definition: { id: 'local', version: '1', steps: [{ id: 'one' }] }, input: {}, eventStore: store,
    adapter: { async execute(_step, context) { context.signal.addEventListener('abort', abortObserved, { once: true }); admitted(); await pending; return { outcome: 'completed' }; } } });
  try {
    const started = cancelled.start(); await ready; const disposal = cancelled.dispose(); assert.equal(cancelled.dispose(), disposal);
    await aborted; let drained = false; void disposal.then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false);
    finish(); await started; await disposal;
    assert.equal(cancelled.getSnapshot().status, 'cancelled');
    const log = await store.read('cancelled-original'); assert.equal(log.filter(event => event.type === 'run_cancelled').length, 1);
    assert.equal(log.filter(event => event.type === 'run_completed').length, 0);
    await cancelled.start(); assert.equal(cancelled.getSnapshot().status, 'cancelled');
    assert.deepEqual(await store.read('cancelled-original'), log);
  } finally { finish(); await cancelled.dispose(); }
});

test('W5 0533 task disposal drains original pending provider and closes exact completion subscriptions after settlement', async () => {
  let admit!: (value: any) => void, entered!: () => void, finish!: (value: any) => void, terminated!: () => void;
  const provider = new Promise<any>(resolve => { admit = resolve; }); const ready = new Promise<void>(resolve => { entered = resolve; });
  const exit = new Promise<any>(resolve => { finish = resolve; }); const termination = new Promise<void>(resolve => { terminated = resolve; });
  let starts = 0, removed = 0, completed = 0, subscriberErrors = 0; const signals: string[] = [];
  const runtime = new BackgroundTaskRuntime({ maxTasks: 1,
    shell: { async start(input) { starts++; input.onStdout?.('original output'); entered(); return provider; } },
    onCompletionSubscriberError() { subscriberErrors++; } });
  const removedSubscription = runtime.subscribeCompletionEvents(() => { removed++; }); removedSubscription.dispose(); removedSubscription.dispose();
  const failing = runtime.subscribeCompletionEvents(() => { throw Error('W5 subscriber refusal'); });
  const live = runtime.subscribeCompletionEvents(event => { completed++; assert.equal(event.sessionId, 'original-session'); });
  let starting: Promise<any> | undefined;
  try {
    starting = runtime.start({ command: 'injected-only', cwd: root, sessionId: 'original-session', agentId: 'original-agent' }); await ready;
    await assert.rejects(runtime.start({ command: 'second', cwd: root }), /max tasks/);
    const disposal = runtime.dispose(); assert.equal(runtime.dispose(), disposal);
    let drained = false; void disposal.then(() => { drained = true; });
    await assert.rejects(runtime.start({ command: 'late', cwd: root }), /draining/);
    assert.throws(() => runtime.subscribeCompletionEvents(() => {}), /draining/);
    await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false); assert.equal(starts, 1);
    admit({ pid: 123, exit, terminate(signal: string) { signals.push(signal); terminated(); } });
    const task = await starting; await termination;
    assert.deepEqual(signals, ['SIGTERM']); assert.equal(drained, false);
    finish({ exitCode: null, exitSignal: 'SIGTERM' }); await disposal;
    assert.equal(runtime.get(task.taskId)?.status, 'cancelled'); assert.equal(completed, 1); assert.equal(removed, 0); assert.equal(subscriberErrors, 1);
    assert.equal(failing.active, false); assert.equal(live.active, false); assert.equal(removedSubscription.active, false);
    assert.throws(() => runtime.subscribeCompletionEvents(() => {}), /disposed/);
    await runtime.dispose(); assert.equal(completed, 1); assert.equal(signals.length, 1);
  } finally {
    admit({ pid: 123, exit, terminate() { terminated(); } }); finish({ exitCode: null, exitSignal: 'SIGTERM' });
    await starting; await runtime.dispose();
  }
});

test('W5 0533 session goal and todo bundles compose original shared storage with project owned plan files', async () => {
  const events = new InMemorySessionEventStore(); const sessionKey = 'bundle-original', turnId = 'bundle-turn';
  await events.append(sessionKey, turnId, { type: 'turn_started' });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const transcript = new InMemoryTranscriptWriter({ eventStore: events }); const storage = { transcript, projections };
  const sink = new RuntimeEntityStore(); const observation = new RuntimeObservation({ projectId: '/bundle-project', sessionId: sessionKey }, sink);
  const calls: string[] = [];
  try {
    const { goalManager } = new SessionGoalBundle({ sessionKey, storage, uuid: () => 'bundle-id', observation }).compose();
    const { planFileManager, planTodoManager } = new SessionPlanTodoBundle({ sessionKey, projectRoot: '/bundle-project', storage, observation,
      planStorage: { ensureDirectory(path) { calls.push('ensure:' + path); }, readText(path) { calls.push('read:' + path); return '# Original plan'; } } }).compose();
    assert.equal(planFileManager.getPlanDirectoryPath(), '/bundle-project/.pilotdeck/plans');
    assert.equal(planFileManager.readPlanFile('.pilotdeck/plans/original.md', '/bundle-project'), '# Original plan');
    assert.deepEqual(calls, ['ensure:/bundle-project/.pilotdeck/plans', 'read:/bundle-project/.pilotdeck/plans/original.md']);
    const goal = goalManager.forSession(sessionKey), todo = planTodoManager.forSession(sessionKey);
    assert.equal((await goal.create('Original goal', { turnId })).id, 'goal-bundle-id');
    await todo.markPlanApproved('# Original plan', { turnId });
    await todo.writeTodos([{ id: 'original', content: 'Original', status: 'pending' }], { turnId });
    assert.throws(() => goalManager.forSession('other'), /belongs to/); assert.throws(() => planTodoManager.forSession('other'), /belongs to/);
    const records = sink.query({ projectId: '/bundle-project', sessionId: sessionKey }).records; assert.equal(records.length, 3);
    assert.deepEqual((await events.read()).entries.map(entry => entry.type), ['turn_started', 'goal_changed', 'plan_todo_plan_changed', 'plan_todo_written']);
    const committed = await events.read(); goal.getSnapshot(); todo.getSnapshot();
    assert.deepEqual(await events.read(), committed); assert.deepEqual(sink.query({ projectId: '/bundle-project', sessionId: sessionKey }).records, records);
    await transcript.recordSessionEvent(sessionKey, turnId, { type: 'goal_changed', revision: 2,
      goal: { ...goal.getSnapshot().goal!, revision: 2, phase: 'paused' } });
    assert.equal(goal.getSnapshot().goal?.phase, 'paused');
  } finally { projections.dispose(); }
});

test('W5 0533 workflow composition control forwards original run identity and retains injected durable store', async () => {
  const home = await directory('workflow-composition-'); const store = new JsonlWorkflowEventStore({ directory: home });
  let entered!: () => void, release!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const executed: string[] = [];
  const { run, control } = await composeWorkflow({ runId: 'composed-original', ownerId: 'original-owner', eventStore: store,
    definition: { id: 'composed', version: '1', steps: [{ id: 'one' }, { id: 'two', dependsOn: ['one'] }] }, input: { original: true },
    adapter: { async execute(step) { executed.push(step.id); if (step.id === 'one') { entered(); await gate; } return { outcome: 'completed' }; } } });
  try {
    assert.equal(control.status().runId, 'composed-original'); assert.deepEqual(control.status(), run.getSnapshot());
    const started = control.start(); await ready; await control.pause(); release(); await started;
    assert.equal(control.status().status, 'paused'); await control.resume(); assert.equal(run.getSnapshot().status, 'completed');
    assert.deepEqual(executed, ['one', 'two']);
    const log = await store.read('composed-original'); assert.ok(log.every(event => event.ownerId === 'original-owner'));
    const disposal = control.dispose(); assert.equal(run.dispose(), disposal); await disposal;
    await control.cancel(); await control.start(); control.status();
    assert.deepEqual(await store.read('composed-original'), log);
    const restored = await WorkflowRun.restore({ runId: 'composed-original', ownerId: 'original-owner',
      eventStore: new JsonlWorkflowEventStore({ directory: home }), adapter: { async execute() { assert.fail('Settled original must not execute'); } } });
    try { assert.deepEqual(restored.getSnapshot(), run.getSnapshot()); await restored.start(); }
    finally { await restored.dispose(); }
  } finally { release(); await control.dispose(); }
});

test('W5 0533 managed SOP Gateway boot selects installed service and competing boot cannot stop original owner', async () => {
  const home = await directory('managed-gateway-'); const projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const probe = createServer(); await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const endpoint = 'http://127.0.0.1:' + (probe.address() as { port: number }).port;
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const configPath = join(home, 'pilotdeck.yaml');
  await put(configPath, { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } },
    modules: { sop: { enabled: true, implementationId: 'portable-sop', contract: 'sop.lifecycle/v4', transport: 'sop-http-v4',
      endpoint, credentialEnv: 'W5_GATEWAY_SOP_TOKEN', localRuntime: { enabled: true,
        python: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b/venv/bin/python',
        dataDirectory: join(home, 'original-db'), maxConcurrency: 7 } } } });
  const options = { projectRoot, pilotHome: home, env: { PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath,
    W5_GATEWAY_SOP_TOKEN: 'w5-gateway-token', PILOTDECK_TELEMETRY_ENABLED: '0' } };
  const local = createLocalGateway(options);
  try {
    await local.ready;
    const health = await (await fetch(endpoint + '/healthz')).json() as any; assert.equal(health.maxConcurrency, 7);
    assert.equal((await fetch(endpoint + '/v4/ready', { headers: { authorization: 'Bearer w5-gateway-token' } })).status, 200);
    const competing = createLocalGateway(options);
    try { await assert.rejects(competing.ready, /EADDRINUSE/); } finally { await competing.dispose(); }
    assert.equal((await fetch(endpoint + '/healthz')).status, 200);
    assert.equal(existsSync(join(home, 'original-db/runtime.sqlite')), true);
    assert.equal(existsSync(join(home, 'auth.db')), false);
  } finally { await local.dispose(); }
  await assert.rejects(fetch(endpoint + '/healthz', { signal: AbortSignal.timeout(500) }));
});

test('W5 0533 installed Runtime Host and node executor preserve original call metadata model result and session disposal', async () => {
  const home = await directory('installed-node-executor-'); const probe = createServer();
  await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const endpoint = 'http://127.0.0.1:' + (probe.address() as { port: number }).port;
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const managed = await startLocalSopV4({ endpoint, python: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b/venv/bin/python',
    dataDirectory: join(home, 'db'), token: 'w5-node-token', env: { ...process.env } });
  const client = new SopExecutionClient(endpoint, 'w5-node-token'); const calls: SopCall[] = [], submissions: any[] = [];
  let disposed = 0, defaults = 0, validated = 0; const diagnostics: unknown[] = [];
  let confirmed!: () => void; const submitted = new Promise<void>(resolve => { confirmed = resolve; });
  const request = client.request.bind(client);
  client.request = async <T>(path: string, scope?: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
    const result = await request<T>(path, scope, body, signal); if (path.endsWith('/submit')) confirmed(); return result;
  };
  const executor = createSopNodeExecutor({
    async validate(call) { validated++; assert.equal(call.scope, home); },
    defaultModel() { defaults++; return { provider: 'unexpected', model: 'unexpected' }; },
    async createSession(call) {
      assert.equal(validated, 1); calls.push(call);
      return { abort() { assert.fail('Successful original must not abort'); }, async dispose() { disposed++; },
        async *submit(input: any, options: any) {
          submissions.push({ input, options });
          yield { type: 'turn_completed', result: { type: 'success', usage: { inputTokens: 2, outputTokens: 3 },
            structuredOutput: { status: 'completed', output: { original: true }, nextNodeId: null, handoffText: null, slotUpdates: null } } };
        } } as any;
    },
  });
  const host = new SopExecutionHost(client, executor, error => diagnostics.push(error));
  try {
    await client.request('/v4/definitions', undefined, { schema: 'sop.definition/v4', skill_id: 'node-local', version: '1',
      start_node_id: 'node', terminal_node_ids: ['node'], nodes: [{ node_id: 'node', instruction: 'Original local instruction', model: { provider: 'local', model: 'selected' } }], edges: [] });
    const { runId } = await client.call('run_sop', home, { requestId: 'original-node-request', sopId: 'node-local', version: '1', input: { originalQuery: 'local value' } });
    await host.start(); await submitted; await host.dispose();
    assert.equal(calls.length, 1); assert.equal(disposed, 1); assert.equal(defaults, 0); assert.deepEqual(diagnostics, []);
    const call = calls[0]; assert.equal(call.runId, runId); assert.equal(call.attempt, 1);
    assert.equal(submissions.length, 1); const submission = submissions[0];
    assert.equal(submission.options.turnId, 'sop-' + call.id + '-1');
    assert.deepEqual(submission.options.metadata, { sopRunId: runId, sopCallId: call.id, sopAttempt: 1 });
    assert.deepEqual(submission.options.modelOverride, { provider: 'local', model: 'selected' });
    assert.match(submission.input.text, /Original local instruction/); assert.match(submission.input.text, /local value/);
    assert.match(submission.input.text, new RegExp(call.id + '-1'));
    const status = await client.call('sop_status', home, { runId }); assert.equal(status.status, 'completed');
    const results = await client.call('sop_result', home, { runId }); assert.deepEqual((results.items as any[])[0].output, { original: true });
    assert.equal(existsSync(join(home, '.sop-results', runId as string, call.executionId, call.id + '-1')), true);
    await host.dispose(); assert.equal(disposed, 1);
  } finally { await host.dispose(); await managed.stop(); }
});

test('W5 0533 actual killed installed SOP scheduler preserves original lease unknown and accepts only original late receipt', async () => {
  const home = await directory('killed-installed-sop-'); const db = join(home, 'runtime.sqlite');
  const marker = join(home, 'effect.txt'); const receipt = join(home, 'original.json');
  const python = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b/venv/bin/python';
  const prepare = `import json,time\nfrom pathlib import Path\nfrom staffdeck_sop_core import SopDefinition\nfrom staffdeck_sop_runtime.storage import SqliteStore\nfrom staffdeck_sop_runtime.execution_v4 import ExecutionService\ns=SqliteStore(${JSON.stringify(db)})\nr=ExecutionService(s,1,lambda:1000)\ns.put(SopDefinition.from_value({"schema":"sop.definition/v4","skill_id":"local","version":"1","start_node_id":"node","terminal_node_ids":["node"],"nodes":[{"node_id":"node"}],"edges":[]}))\ncommand={"requestId":"original","sopId":"local","version":"1"}\nrun=r.start("original-scope",command)["runId"]\ncall=r.claim("original-host")[0]\nPath(${JSON.stringify(marker)}).write_text("one original effect")\nPath(${JSON.stringify(receipt)}).write_text(json.dumps({"run":run,"call":call,"command":command}))\nprint("W5-original-committed",flush=True)\ntime.sleep(30)\n`;
  const child = spawn(python, ['-c', prepare], { cwd: home, env: { ...process.env, PYTHONPATH: undefined }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', data => { output += data; }); child.stderr.on('data', data => { output += data; });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw Error(output); }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('W5 scheduler handshake timeout: ' + output)), 5000); })]);
    clearTimeout(timer); assert.match(output, /W5-original-committed/);
    const exited = once(child, 'exit'); assert.equal(child.kill('SIGKILL'), true); assert.deepEqual(await exited, [null, 'SIGKILL']);
    const recover = `import json\nfrom pathlib import Path\nfrom staffdeck_sop_core import SopCoreError\nfrom staffdeck_sop_runtime.storage import SqliteStore\nfrom staffdeck_sop_runtime.execution_v4 import ExecutionService\na=json.loads(Path(${JSON.stringify(receipt)}).read_text())\ns=SqliteStore(${JSON.stringify(db)})\nr=ExecutionService(s,1,lambda:1061)\nassert r.claim("replacement-host")==[]\nassert r.status("original-scope",a["run"])["status"]=="result_unknown"\nassert r.claim("another-host")==[]\ntry:\n r.retry("original-scope",a["run"],{"requestId":"unsafe-retry","callIds":[a["call"]["id"]]})\n raise AssertionError("unknown replay admitted")\nexcept SopCoreError as e:\n assert e.code=="SOP_RETRY_INVALID"\ntry:\n r.submit(a["call"]["id"],{"requestId":"wrong-receipt","leaseToken":"wrong","status":"completed"})\n raise AssertionError("wrong lease admitted")\nexcept SopCoreError as e:\n assert e.code=="SOP_LEASE_STALE"\nbody={"requestId":"original-late-receipt","leaseToken":a["call"]["lease"]["token"],"status":"completed","output":{"original":True}}\nfirst=r.submit(a["call"]["id"],body)\nassert r.submit(a["call"]["id"],body)==first\nassert r.start("original-scope",a["command"])["runId"]==a["run"]\nassert r.status("original-scope",a["run"])["status"]=="completed"\nassert r.claim("after-confirmation")==[]\ns.close()\ns=SqliteStore(${JSON.stringify(db)})\nr=ExecutionService(s,1,lambda:1062)\nassert r.status("original-scope",a["run"])["status"]=="completed"\ns.close()\nprint(json.dumps({"run":a["run"],"call":a["call"]["id"],"unknown_no_replay":True,"original_receipt_reconciled":True}))\n`;
    const result = spawnSync(python, ['-c', recover], { cwd: home, env: { ...process.env, PYTHONPATH: undefined }, encoding: 'utf8', timeout: 5000 });
    await writeFile(join(home, 'recovery.log'), result.stdout + result.stderr); assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).original_receipt_reconciled, true);
    assert.equal(await readFile(marker, 'utf8'), 'one original effect');
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited; }
  }
});

test('W5 0533 managed Gateway SOP runs actual isolated AgentLoop with local model and original durable result', async () => {
  const home = await directory('managed-agentloop-'); const projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const probe = createServer(); await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const endpoint = 'http://127.0.0.1:' + (probe.address() as { port: number }).port;
  await new Promise<void>(resolve => probe.close(() => resolve())); const observed: any[] = [];
  const model = { providerId: 'test', getCapabilities: () => ({ supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 }),
    getMultimodal: () => ({}), getProviderProtocol: () => 'openai' as const, getProviderBaseUrl: () => 'http://127.0.0.1:1',
    async complete() { throw Error('Unexpected complete'); },
    async *stream(request: any) {
      observed.push(request);
      if (!request.tools?.length) {
        yield { type: 'message_start', role: 'assistant' }; yield { type: 'text_delta', text: '{"title":"Local SOP"}' };
        yield { type: 'message_end', finishReason: 'stop' }; return;
      }
      const text = JSON.stringify(request.messages); assert.match(text, /Execute this SOP node/); assert.match(text, /original-local-input/);
      const toolCall = { id: 'w5-structured-original', name: 'structured_output', input: { value: { status: 'completed', output: { original: true }, reply: 'local' } } };
      yield { type: 'message_start', role: 'assistant' }; yield { type: 'tool_call_start', id: toolCall.id, name: toolCall.name };
      yield { type: 'tool_call_end', toolCall }; yield { type: 'message_end', finishReason: 'tool_call' };
    } };
  const configPath = join(home, 'pilotdeck.yaml');
  await put(configPath, { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: { capabilities: {
      supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 } } } } } },
    modules: { sop: { enabled: true, implementationId: 'portable-sop', contract: 'sop.lifecycle/v4', transport: 'sop-http-v4', endpoint,
      credentialEnv: 'W5_AGENTLOOP_SOP_TOKEN', localRuntime: { enabled: true,
        python: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b/venv/bin/python', dataDirectory: join(home, 'original-db') } } } });
  const local = createLocalGateway({ projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot, permissionMode: 'bypassPermissions',
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, W5_AGENTLOOP_SOP_TOKEN: 'w5-agentloop-token', PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelInvocationProviderFactory: () => [model] as never });
  try {
    await local.ready; const client = new SopExecutionClient(endpoint, 'w5-agentloop-token');
    await client.request('/v4/definitions', undefined, { schema: 'sop.definition/v4', skill_id: 'actual-loop', version: '1', start_node_id: 'node',
      terminal_node_ids: ['node'], nodes: [{ node_id: 'node', instruction: 'Return original local result' }], edges: [] });
    const gateway = local.gateway as any;
    const original = await gateway.sopExecution({ projectKey: projectRoot, operation: 'run_sop', input: {
      requestId: 'original-managed-loop', sopId: 'actual-loop', version: '1', input: { originalQuery: 'original-local-input' } } });
    const status = await gateway.sopExecution({ projectKey: projectRoot, operation: 'sop_wait', input: { runId: original.runId, timeoutMs: 5000 } });
    assert.equal(status.status, 'completed', JSON.stringify(status));
    const results = await gateway.sopExecution({ projectKey: projectRoot, operation: 'sop_result', input: { runId: original.runId } });
    assert.deepEqual(results.items[0].output, { original: true });
    const nodeRequests = observed.filter(request => request.tools?.length); assert.equal(nodeRequests.length, 1);
    assert.ok(nodeRequests[0].tools.every((tool: any) => tool.name === 'structured_output'));
    const repeated = await gateway.sopExecution({ projectKey: projectRoot, operation: 'run_sop', input: {
      requestId: 'original-managed-loop', sopId: 'actual-loop', version: '1', input: { originalQuery: 'original-local-input' } } });
    assert.equal(repeated.runId, original.runId);
    const cold = new SopExecutionClient(endpoint, 'w5-agentloop-token');
    assert.equal((await cold.call('sop_status', projectRoot, { runId: original.runId })).status, 'completed');
    assert.equal(observed.filter(request => request.tools?.length).length, 1);
  } finally { await local.dispose(); }
  await assert.rejects(fetch(endpoint + '/healthz', { signal: AbortSignal.timeout(500) }));
});
