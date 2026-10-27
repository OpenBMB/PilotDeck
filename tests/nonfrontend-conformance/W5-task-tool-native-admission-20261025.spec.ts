import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createTaskCreateTool } from '../../src/tool/builtin/taskTools.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import type { DetachedShellRequest } from '../../src/tool/execution-world/DetachedShellPort.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 actual task_create retains admitted identity and environment through native persistence wait', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-tool-native-admission-'));
  const filePath = join(home, 'state.json'), store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
  const entered = deferred(), release = deferred(), write = store.write.bind(store);
  let writes = 0, decisions = 0;
  store.write = async snapshot => { writes++; if (writes === 1) { entered.resolve(); await release.promise; } await write(snapshot); };
  const requests: DetachedShellRequest[] = [];
  const tasks = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(home, 'output'),
    shell: { async start(request) { requests.push({ ...request, env: { ...request.env } }); return {
      exit: Promise.resolve({ exitCode: 0, exitSignal: null }), terminate() { assert.fail('Controlled child already exited'); },
    }; } } });
  const registry = new ToolRegistry(); registry.register(createTaskCreateTool(tasks));
  const tools = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled task admission' } }; } });
  const input = { command: 'original-tool-command', agentId: 'original-agent', kind: 'bash' as 'bash' | 'monitor' };
  const context: PilotDeckToolRuntimeContext = { sessionId: 'original-session', turnId: 'original-turn', cwd: home,
    env: { W5_TASK_VALUE: 'original' }, permissionMode: 'bypassPermissions', now: () => new Date('2026-10-25T00:00:00Z'),
    permissionContext: createDefaultPermissionContext({ cwd: home, mode: 'bypassPermissions', bypassAvailable: true }) };
  const pending = tools.execute({ id: 'original-tool-call', name: 'TaskCreate', input }, context);
  try {
    await entered.promise; assert.equal(requests.length, 0); assert.equal(decisions, 1);
    assert.equal(tasks.list()[0].command, 'original-tool-command');
    input.command = 'replacement-tool-command'; input.agentId = 'replacement-agent'; input.kind = 'monitor';
    context.cwd = join(home, 'replacement'); context.sessionId = 'replacement-session'; context.env!.W5_TASK_VALUE = 'replacement';
    release.resolve(); const result = await pending;
    assert.equal(result.type, 'success'); if (result.type !== 'success') assert.fail('Expected task_create result');
    assert.equal(result.toolCallId, 'original-tool-call'); assert.equal(result.toolName, 'task_create');
    const taskId = (result.data as { taskId: string }).taskId;
    await tasks.wait(taskId); await store.flush();
    const cold = new JsonFileBackgroundTaskSnapshotStore({ filePath }).load();
    assert.equal(cold.length, 1); const task = cold[0].task;
    assert.equal(task.taskId, taskId); assert.equal(task.command, 'original-tool-command'); assert.equal(task.cwd, home);
    assert.equal(task.sessionId, 'original-session'); assert.equal(task.agentId, 'original-agent'); assert.equal(task.kind, 'bash');
    assert.equal(task.status, 'completed'); assert.equal(requests.length, 1); assert.equal(decisions, 1);
    assert.equal(requests[0].command, 'original-tool-command'); assert.equal(requests[0].cwd, home); assert.equal(requests[0].env?.W5_TASK_VALUE, 'original');
    assert.equal(input.command, 'replacement-tool-command'); assert.equal(context.env!.W5_TASK_VALUE, 'replacement');
    t.diagnostic(JSON.stringify({ actualToolRuntime: true, alias: 'TaskCreate', returnedTool: result.toolName,
      nativeWrites: writes, providerStarts: requests.length, permissionDecisions: decisions, taskId,
      originalCommand: task.command, originalSession: task.sessionId, originalAgent: task.agentId, originalKind: task.kind,
      providerEnv: requests[0].env?.W5_TASK_VALUE, coldStatus: task.status,
      scope: 'Caller mutation only after original native admission write entered;no permission-wait/wire/AgentLoop or physical shell claim' }));
  } finally { release.resolve(); await pending; await tasks.dispose(); registry.dispose(); }
});
