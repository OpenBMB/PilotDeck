import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import test from 'node:test';
import { parse } from 'yaml';
import { createModelRuntime } from '../../src/model/ModelRuntime.js';
import { parseModelConfig } from '../../src/model/config/parseModelConfig.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 2540 original Cron Gateway AgentLoop completes one real model turn and cold history does not resend', { timeout: 55000 }, async () => {
  const secrets = parseEnv(readFileSync('/Users/a1/Desktop/.env_test', 'utf8'));
  const apiKey = secrets.PILOTDECK_MODEL_API_KEY ?? secrets.OPENAI_API_KEY; assert.ok(apiKey);
  const raw = parse(readFileSync('/Users/a1/.pilotdeck/pilotdeck.yaml', 'utf8'));
  const original = raw.model?.providers?.provider2, modelId = 'claude-sonnet-5';
  assert.ok(original?.models?.[modelId]); assert.equal(original.protocol, 'anthropic');
  assert.equal(original.apiKey === apiKey, true, 'Existing route must match authorized credential');
  const modelConfig = parseModelConfig({ providers: { w5: { ...original, apiKey,
    models: { [modelId]: original.models[modelId] }, timeoutMs: 40000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 } } } });
  let sends = 0, httpStatus: number | undefined, terminalEvents = 0, textEvents = 0;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  const native = createModelRuntime(modelConfig, { signal: controller.signal, streamTimeoutMs: 40000,
    retryPolicy: { decide: () => ({ maxRetries: 0, delayMs: 0 }) },
    fetch: async (input, init) => {
      assert.equal(sends, 0, 'One real send cap'); sends++;
      const response = await fetch(input, init); httpStatus = response.status; return response;
    } });
  const model = { ...native, async *stream(...args: Parameters<typeof native.stream>) {
    for await (const event of native.stream(...args)) {
      if (event.type === 'message_end') terminalEvents++;
      if (event.type === 'text_delta') textEvents++;
      yield event;
    }
  } };
  const home = await mkdtemp(join(root!, 'real-gateway-cron-')), projectRoot = join(home, 'project');
  await mkdir(projectRoot); await mkdir(join(home, 'projects', 'w5-original'), { recursive: true });
  await writeFile(join(home, 'projects', 'w5-original', '.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1,
    agent: { model: `w5/${modelId}`, interactionProfile: 'headless', maxContextTokens: 32768, maxOutputTokens: 128 },
    extension: { builtinPluginsEnabled: { funasr: false } },
    router: { enabled: true, tokenSaver: { enabled: false }, zeroUsageRetry: { enabled: false } },
    model: { providers: { w5: { protocol: 'anthropic', url: 'https://unused.invalid', apiKey: 'process-only',
      models: { [modelId]: { capabilities: { supportsStreaming: true, supportsToolUse: true, maxContextTokens: 32768, maxOutputTokens: 128 } } } } } },
    cron: { enabled: true, timezone: 'UTC', maxConcurrentRuns: 1, runTimeoutMinutes: 1 },
  }));
  const boot = () => {
    const automation = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() } });
    const local = createLocalGateway({ projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot,
      ...automation.getInitialGatewayOptions(), permissionMode: 'bypassPermissions',
      env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
      sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }),
      __testModelFactory: () => model });
    return { local, automation, async start() {
      await local.ready; automation.attach({ agentGateway: local.gateway, isProjectBusy: local.isProjectBusy, updateSubsystems: local.updateSubsystems });
      await automation.start();
    }, async dispose() { try { await automation.stop(); } finally { await local.dispose(); } } };
  };
  let taskId = '', childTaskId = '', runId = '', completed = false;
  const first = boot();
  try {
    await first.start();
    const originalTask = await first.local.gateway.cronCreate({ projectKey: projectRoot, sessionKey: 'local:original', channelKey: 'local',
      message: 'Reply with W5_CRON_OK only. Do not call tools or inspect files.',
      schedule: { type: 'once', runAt: new Date(Date.now() + 3600000).toISOString() } });
    taskId = originalTask.task.taskId;
    const immediate = await first.local.gateway.cronRunNow({ projectKey: projectRoot, taskId });
    assert.equal(immediate.started, true); assert.ok(immediate.taskId); childTaskId = immediate.taskId;
    assert.notEqual(childTaskId, taskId);
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      const page = await first.local.gateway.cronList({ projectKey: projectRoot, includeHistory: true });
      const run = page.recentRuns?.find(row => row.taskId === childTaskId);
      if (run) {
        assert.equal(run.outcome, 'completed'); assert.equal(run.sessionKey, 'cron:' + childTaskId);
        runId = run.runId; completed = true; break;
      }
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    assert.equal(completed, true); assert.equal(sends, 1); assert.equal(httpStatus, 200);
    assert.ok(textEvents > 0); assert.equal(terminalEvents, 1);
  } finally { await first.dispose(); clearTimeout(timeout); }
  const paths = resolveCronPaths({ pilotHome: home, projectKey: projectRoot });
  const bytes = readFileSync(paths.runHistoryFile);
  const second = boot();
  try {
    await second.start();
    const page = await second.local.gateway.cronList({ projectKey: projectRoot, includeHistory: true });
    assert.equal(page.tasks.find(row => row.taskId === taskId)?.status, 'scheduled');
    assert.equal(page.recentRuns?.filter(row => row.taskId === childTaskId && row.runId === runId).length, 1);
    assert.equal(sends, 1); assert.ok(readFileSync(paths.runHistoryFile).equals(bytes));
    const cold = await new CronTaskStore(paths).listRuns(); assert.equal(cold.length, 1); assert.equal(cold[0].runId, runId);
  } finally { await second.dispose(); controller.abort(); }
  writeFileSync(join(root!, 'provider-safe-result.json'), JSON.stringify({ sends, http_status: httpStatus, terminal_events: terminalEvents,
    text_events: textEvents, taskId, childTaskId, runId, completed, cold_history_count: 1, credentials_persisted: false,
    profile: 'Original ProjectAutomationBundle/Gateway/stdio AgentLoop/native Cron storage with original real ModelRuntime via modelFactory; constant config revision helper; headless, one text turn, no tools',
    windows: 'USER_EXCLUDED_NOT_TESTED' }, null, 2) + '\n');
});
