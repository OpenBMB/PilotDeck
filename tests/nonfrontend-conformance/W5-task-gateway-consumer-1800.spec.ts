import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { createNodeExecutionWorldBundle, type ExecutionWorldBundle } from '../../src/tool/execution-world/ExecutionWorldBundle.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1800 actual local Gateway task controls retain original native project and session ownership without model admission', async () => {
  const home = await mkdtemp(join(root!, 'task-gateway-')), projectRoot = join(home, 'project');
  await mkdir(projectRoot); const configPath = join(home, 'pilotdeck.json');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {
      capabilities: { supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 },
    } } } } } }));
  const worlds = new Map<string, ExecutionWorldBundle>(); let modelEffects = 0;
  const model = { providerId: 'test', getCapabilities: () => ({ supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 }),
    getMultimodal: () => ({}), getProviderProtocol: () => 'openai' as const, getProviderBaseUrl: () => 'http://127.0.0.1:1',
    async complete() { modelEffects++; throw Error('No model admission'); }, async *stream() { modelEffects++; throw Error('No model admission'); } };
  const local = createLocalGateway({ projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot,
    permissionMode: 'bypassPermissions', env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { modelEffects++; throw Error('No title admission'); } }),
    modelInvocationProviderFactory: () => [model] as never,
    executionWorldBundleFactory(input) {
      const world = createNodeExecutionWorldBundle({ ...input, projectId: input.projectRoot, sandboxMode: 'danger-full-access' });
      worlds.set(input.projectRoot, world); return world;
    },
  });
  let taskId: string | undefined;
  try {
    await local.ready;
    assert.ok(local.gateway.backgroundTasks); assert.ok(local.gateway.stopBackgroundTask);
    assert.deepEqual(await local.gateway.backgroundTasks({ projectKey: projectRoot, sessionKey: 'original-session' }), { backgrounded: false, reason: 'no_foreground_tasks' });
    const world = worlds.get(projectRoot); assert.ok(world);
    const task = await world.backgroundTasks.start({ command: JSON.stringify(process.execPath) + ' -e "setInterval(() => {}, 1000)"',
      cwd: projectRoot, sessionId: 'original-session', agentId: 'original-agent' }); taskId = task.taskId;
    assert.equal(world.backgroundTasks.get(taskId)?.status, 'running');
    const before = world.backgroundTasks.list();
    for (const input of [{ sessionKey: 'foreign-session', taskId }, { sessionKey: 'original-session', taskId: 'missing-task' }]) {
      await assert.rejects(local.gateway.stopBackgroundTask({ projectKey: projectRoot, ...input }), { code: 'BACKGROUND_TASK_NOT_FOUND' });
      assert.deepEqual(await local.gateway.backgroundTasks({ projectKey: projectRoot, ...input }), { backgrounded: false, reason: 'task_not_found' });
    }
    await assert.rejects(local.gateway.stopBackgroundTask({ projectKey: projectRoot, sessionKey: ' ', taskId }), { code: 'INVALID_SESSION_KEY' });
    await assert.rejects(local.gateway.stopBackgroundTask({ projectKey: projectRoot, sessionKey: 'original-session', taskId: ' ' }), { code: 'INVALID_TASK_ID' });
    await assert.rejects(local.gateway.backgroundTasks({ projectKey: projectRoot, sessionKey: ' ' }), { code: 'INVALID_SESSION_KEY' });
    assert.deepEqual(await local.gateway.backgroundTasks({ projectKey: projectRoot, sessionKey: 'original-session', taskId }), { backgrounded: false, reason: 'no_foreground_tasks' });
    assert.deepEqual(world.backgroundTasks.list(), before); assert.equal(modelEffects, 0);
    assert.deepEqual(await local.gateway.stopBackgroundTask({ projectKey: projectRoot, sessionKey: 'original-session', taskId }), { stopped: true, status: 'cancelled' });
    const stopped = await world.backgroundTasks.wait(taskId); assert.equal(stopped?.task.status, 'cancelled');
    assert.equal(stopped?.task.sessionId, 'original-session'); assert.equal(stopped?.task.taskId, taskId);
    assert.deepEqual(await local.gateway.stopBackgroundTask({ projectKey: projectRoot, sessionKey: 'original-session', taskId }), { stopped: true, status: 'cancelled' });
    assert.deepEqual(await local.gateway.backgroundTasks({ projectKey: projectRoot, sessionKey: 'original-session', taskId }), { backgrounded: false, reason: 'task_not_found' });
    assert.equal(modelEffects, 0);
  } finally { await local.dispose(); }
});
