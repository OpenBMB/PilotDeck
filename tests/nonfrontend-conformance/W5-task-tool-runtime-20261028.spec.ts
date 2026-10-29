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

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-tool-runtime-'));
  const filePath = join(root, 'state.json');
  const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
  const requests: DetachedShellRequest[] = [];
  const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(root, 'output'),
    shell: { async start(request) {
      requests.push({ command: request.command, cwd: request.cwd, env: { ...request.env } });
      return { exit: Promise.resolve({ exitCode: 0, exitSignal: null }),
        terminate() { assert.fail('Controlled child already exited'); } };
    } },
  });
  const registry = new ToolRegistry();
  registry.register(createTaskCreateTool(runtime));
  const context: PilotDeckToolRuntimeContext = {
    sessionId: 'original-session', turnId: 'original-turn', cwd: root, env: { TASK_VALUE: 'original' },
    permissionMode: 'bypassPermissions', permissionContext: createDefaultPermissionContext({
      cwd: root, mode: 'bypassPermissions', bypassAvailable: true,
    }),
  };
  return { root, filePath, store, runtime, registry, context, requests };
}

test('W5 task actual ToolRuntime retains permission-selected command through native admission wait', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const caller = { command: 'caller-command', agentId: 'caller-agent', kind: 'bash' as const };
  const selected = { command: 'selected-command', agentId: 'selected-agent', kind: 'monitor' as const };
  const write = f.store.write.bind(f.store);
  let writes = 0, decisions = 0;
  f.store.write = async snapshot => {
    if (++writes === 1) { entered.resolve(); await release.promise; }
    return write(snapshot);
  };
  const toolRuntime = new ToolRuntime(f.registry, { async decide(_tool, input, context, callId) {
    decisions++;
    assert.equal(input, caller); assert.equal(callId, 'original-call');
    assert.equal(context.sessionId, 'original-session');
    return { type: 'allow', reason: { type: 'runtime', message: 'selected input' }, updatedInput: selected };
  } });
  const pending = toolRuntime.execute({ id: 'original-call', name: 'task_create', input: caller }, f.context);
  try {
    await entered.promise;
    assert.equal(f.requests.length, 0);
    assert.equal(f.runtime.list()[0]?.command, selected.command);
    caller.command = 'late-caller'; selected.command = 'late-selected'; selected.agentId = 'late-agent';
    f.context.cwd = join(f.root, 'late'); f.context.env!.TASK_VALUE = 'late'; f.context.sessionId = 'late-session';
    release.resolve();
    const result = await pending;
    assert.equal(result.type, 'success'); assert.equal(result.toolCallId, 'original-call');
    assert.equal(result.toolName, 'task_create');
    if (result.type !== 'success') assert.fail('Expected task creation success');
    const taskId = (result.data as { taskId: string }).taskId;
    await f.runtime.wait(taskId); await f.store.flush();
    const stored = new JsonFileBackgroundTaskSnapshotStore({ filePath: f.filePath }).load();
    assert.equal(stored.length, 1);
    assert.deepEqual({ command: stored[0].task.command, cwd: stored[0].task.cwd,
      agentId: stored[0].task.agentId, sessionId: stored[0].task.sessionId,
      kind: stored[0].task.kind, status: stored[0].task.status }, {
      command: 'selected-command', cwd: f.root, agentId: 'selected-agent', sessionId: 'original-session',
      kind: 'monitor', status: 'completed',
    });
    assert.equal(f.requests.length, 1);
    assert.equal(f.requests[0].command, stored[0].task.command);
    assert.equal(f.requests[0].cwd, stored[0].task.cwd);
    assert.equal(f.requests[0].env?.TASK_VALUE, 'original');
    assert.equal(decisions, 1);
  } finally {
    release.resolve(); await pending;
    await f.runtime.dispose(); f.registry.dispose();
  }
});

test('W5 task actual ToolRuntime schema and retired runtime refuse before provider effects', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  let decisions = 0, writes = 0;
  const write = f.store.write.bind(f.store);
  f.store.write = async snapshot => { writes++; return write(snapshot); };
  const toolRuntime = new ToolRuntime(f.registry, { async decide() {
    decisions++; entered.resolve(); await release.promise;
    return { type: 'allow', reason: { type: 'runtime', message: 'late allow' } };
  } });
  const invalid = await toolRuntime.execute({ id: 'invalid-call', name: 'task_create', input: { command: 7 } }, f.context);
  assert.equal(invalid.type, 'error');
  if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
  assert.equal(decisions, 0);
  const pending = toolRuntime.execute({ id: 'retired-call', name: 'task_create', input: { command: 'late' } }, f.context);
  try {
    await entered.promise;
    await f.runtime.dispose();
    release.resolve();
    const result = await pending;
    assert.equal(result.type, 'error'); assert.equal(result.toolCallId, 'retired-call');
    assert.equal(result.toolName, 'task_create');
    if (result.type === 'error') {
      assert.equal(result.error.code, 'tool_execution_failed'); assert.match(result.error.message, /disposed; refusing a new task/);
    }
    assert.equal(decisions, 1); assert.equal(writes, 0); assert.equal(f.requests.length, 0);
    assert.deepEqual(new JsonFileBackgroundTaskSnapshotStore({ filePath: f.filePath }).load(), []);
  } finally {
    release.resolve(); await pending;
    await f.runtime.dispose(); f.registry.dispose();
  }
});
