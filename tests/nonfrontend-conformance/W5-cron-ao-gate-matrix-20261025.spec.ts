import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseCronConfig, defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronManager } from '../../src/cron/runtime/CronManager.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 Cron and Always-On gate matrix preserves disabled surfaces and child tool ownership', async () => {
  const home = await mkdtemp(join(root!, 'cron-ao-gate-matrix-'));
  const projectKey = join(home, 'project');
  const disabledCron = parseCronConfig({ enabled: false }, [])!;
  assert.equal(disabledCron.enabled, false);

  const disabledManager = new CronManager({ config: disabledCron, pilotHome: home });
  assert.deepEqual(disabledManager.getTools(), []);
  await disabledManager.start();
  await disabledManager.stop();

  const disabledRuntime = new CronRuntime({ config: disabledCron, pilotHome: home, projectKey });
  assert.deepEqual(disabledRuntime.getTools(), []);
  await assert.rejects(disabledRuntime.createTask({
    projectKey,
    message: 'disabled',
    schedule: { type: 'delay', amount: 1, unit: 'hour' },
  }), /Cron is disabled/);
  await disabledRuntime.stop();

  const enabledManager = new CronManager({ config: defaultCronConfig(), pilotHome: home });
  const managerTools = enabledManager.getTools();
  assert.deepEqual(managerTools.map(tool => tool.name), [
    'cron_create', 'cron_list', 'cron_update', 'cron_delete', 'cron_stop', 'cron_run_now',
  ]);
  const registry = new ToolRegistry();
  for (const tool of managerTools) registry.register(tool);
  assert.equal(registry.list().length, 6);
  const childRuntime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, skipToolCreation: true });
  assert.deepEqual(childRuntime.getTools(), []);
  await enabledManager.stop();
  await childRuntime.stop();
  registry.dispose();

  const aoConfig = defaultAlwaysOnConfig();
  aoConfig.projects = { [join(home, 'disabled-project')]: { enabled: false } };
  const aoManager = createAlwaysOnManager({ config: aoConfig, pilotHome: home });
  assert.deepEqual(aoManager.getTools().map(tool => tool.name), [
    'always_on_discovery_plan', 'always_on_report', 'always_on_prepare_workspace', 'always_on_read_chat_history',
  ]);
  await aoManager.start();
  assert.deepEqual(await aoManager.rerunPlan({ projectKey, planId: 'missing' }), {
    runId: '', error: { code: 'project_not_found', message: `No Always-On runtime for project ${projectKey}` },
  });
  await aoManager.stop();

  const directDisabled = createAlwaysOnRuntime({
    config: aoConfig,
    pilotHome: home,
    projectKey: join(home, 'disabled-project'),
  });
  assert.equal(directDisabled.getTools().length, 4);
  directDisabled.bindAgentGateway({
    async *submitTurn() { assert.fail('disabled project must not dispatch'); },
    async abortTurn() { assert.fail('disabled project must not abort'); },
    async closeSession() { assert.fail('disabled project must not close a session'); },
  });
  await directDisabled.start();
  const scheduler = (directDisabled as unknown as { scheduler: { runTickOnce(): Promise<unknown> } }).scheduler;
  assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' });
  await directDisabled.stop();

  const childAo = createAlwaysOnRuntime({ config: aoConfig, pilotHome: home, projectKey, skipToolCreation: true });
  assert.deepEqual(childAo.getTools(), []);
  await childAo.stop();
});
