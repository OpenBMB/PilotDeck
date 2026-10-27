import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import test from 'node:test';
import { parse } from 'yaml';
import { createModelRuntime } from '../../src/model/ModelRuntime.js';
import { parseModelConfig } from '../../src/model/config/parseModelConfig.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 2570 original Always-On Gateway AgentLoop executes real report tool and cold native report retains linkage', { timeout: 55000 }, async () => {
  const secrets = parseEnv(readFileSync('/Users/a1/Desktop/.env_test', 'utf8'));
  const apiKey = secrets.PILOTDECK_MODEL_API_KEY ?? secrets.OPENAI_API_KEY; assert.ok(apiKey);
  const raw = parse(readFileSync('/Users/a1/.pilotdeck/pilotdeck.yaml', 'utf8'));
  const original = raw.model?.providers?.provider2, modelId = 'claude-sonnet-5';
  assert.ok(original?.models?.[modelId]); assert.equal(original.protocol, 'anthropic');
  assert.equal(original.apiKey === apiKey, true, 'Existing route must match authorized credential');
  const nativeConfig = parseModelConfig({ providers: { w5: { ...original, apiKey,
    models: { [modelId]: original.models[modelId] }, timeoutMs: 15000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 } } } });
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 45000);
  let sends = 0, terminals = 0, reportCalls = 0;
  const statuses: number[] = [], advertisedTools: string[][] = [];
  const native = createModelRuntime(nativeConfig, { signal: controller.signal, streamTimeoutMs: 15000,
    retryPolicy: { decide: () => ({ maxRetries: 0, delayMs: 0 }) },
    fetch: async (input, init) => {
      assert.ok(sends < 3, 'Three real sends maximum'); sends++;
      const response = await fetch(input, init); statuses.push(response.status); return response;
    } });
  const model = { ...native, async *stream(...args: Parameters<typeof native.stream>) {
    advertisedTools.push((args[0].tools ?? []).map(tool => tool.name));
    for await (const event of native.stream(...args)) {
      if (event.type === 'message_end') terminals++;
      if (event.type === 'tool_call_end') { assert.equal(event.toolCall.name, 'always_on_report'); reportCalls++; }
      yield event;
    }
  } };
  const home = await mkdtemp(join(root!, 'real-gateway-ao-')), projectRoot = join(home, 'project');
  await mkdir(projectRoot); await writeFile(join(projectRoot, 'original.txt'), 'original unchanged');
  await mkdir(join(home, 'projects', 'w5-original'), { recursive: true });
  await writeFile(join(home, 'projects', 'w5-original', '.cwd'), projectRoot);
  const provider = createNativeAlwaysOnProjectStorageProvider();
  const storage = provider.create({ pilotHome: home, projectKey: projectRoot });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  const now = new Date();
  await storage.cycleStore.create({ runId: 'seed', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Minimal provider conformance\n\n## Execution Steps\nReply W5_AO_OK without any tool calls. No file changes or inspection are needed.\n\n## Verification\nThe reply is the entire execution.');
  await storage.planStore.upsert({ id: 'plan', title: 'Minimal provider conformance', createdAt: now.toISOString(), status: 'ready',
    summary: 'Reply W5_AO_OK', rationale: 'Minimum complete real consumer', dedupeKey: 'w5-real', sourceRunId: 'seed', planFilePath });
  const config = defaultAlwaysOnConfig(); config.projects[projectRoot] = { enabled: true };
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: `w5/${modelId}`, interactionProfile: 'headless',
    maxContextTokens: 32768, maxOutputTokens: 512 }, alwaysOn: config,
    extension: { builtinPluginsEnabled: { funasr: false } },
    router: { enabled: true, tokenSaver: { enabled: false }, zeroUsageRetry: { enabled: false } },
    model: { providers: { w5: { protocol: 'anthropic', url: 'https://unused.invalid', apiKey: 'process-only',
      models: { [modelId]: { capabilities: { supportsStreaming: true, supportsToolUse: true, maxContextTokens: 32768, maxOutputTokens: 512 } } } } } },
  }));
  class PhaseOverrides extends SessionConfigOverrides {
    override set(sessionKey: string, value: Parameters<SessionConfigOverrides['set']>[1]) {
      super.set(sessionKey, sessionKey.startsWith('always-on/execute:')
        ? { ...value, excludeTools: [...(value.excludeTools ?? []), 'always_on_report'] } : value);
    }
  }
  const overrides = new PhaseOverrides();
  const automation = new ProjectAutomationBundle({ pilotHome: home, config: { alwaysOn: config }, sessionOverrides: overrides });
  const local = createLocalGateway({ projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot,
    ...automation.getInitialGatewayOptions(), permissionMode: 'bypassPermissions',
    organizationPolicy: { tools: { allow: ['always_on_report'], deny: [] } },
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }), __testModelFactory: () => model });
  let result: Awaited<ReturnType<NonNullable<typeof local.gateway.alwaysOnRerunPlan>>> | undefined;
  try {
    await local.ready; automation.attach({ agentGateway: local.gateway, isProjectBusy: local.isProjectBusy, updateSubsystems: local.updateSubsystems });
    await automation.start(); assert.ok(local.gateway.alwaysOnRerunPlan);
    result = await local.gateway.alwaysOnRerunPlan({ projectKey: projectRoot, planId: 'plan' });
    assert.equal(result.error, undefined); assert.ok(result.runId);
  } finally {
    writeFileSync(join(root!, 'provider-attempt-safe.json'), JSON.stringify({ sends, http_statuses: statuses, terminals,
      report_calls: reportCalls, error_code: result?.error?.code, advertised_tools: advertisedTools, credentials_persisted: false }, null, 2) + '\n');
    try { await automation.stop(); } finally { await local.dispose(); clearTimeout(timeout); controller.abort(); }
  }
  const cold = provider.create({ pilotHome: home, projectKey: projectRoot });
  const plan = await cold.planStore.getRecord('plan'), cycle = await cold.cycleStore.getRecord('cycle');
  const history = (await readFile(cold.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const markdown = await readFile(join(cold.paths.reportsDir, result!.runId! + '.md'), 'utf8');
  writeFileSync(join(root!, 'provider-safe-result.json'), JSON.stringify({ sends, http_statuses: statuses, terminals, report_calls: reportCalls,
    run_id: result!.runId, plan_status: plan?.status, cycle_id: plan?.workCycleId,
    history: history.map(({ runId, outcome, workCycleId }) => ({ runId, outcome, workCycleId })), advertised_tools: advertisedTools,
    cold_report_marker: markdown.includes('W5_AO_OK'), credentials_persisted: false,
    profile: 'Original automation/Gateway/stdio AgentLoop/report tool and native stores; borrowed real modelFactory, original prompts, only report tool allowed, seeded snapshot/cycle, constant config revision',
    windows: 'USER_EXCLUDED_NOT_TESTED' }, null, 2) + '\n');
  assert.equal(sends, 3); assert.deepEqual(statuses, [200, 200, 200]); assert.equal(terminals, 3); assert.equal(reportCalls, 1);
  assert.ok(advertisedTools.every(names => names.every(name => name === 'always_on_report')));
  assert.equal(plan?.status, 'completed'); assert.equal(plan?.workCycleId, 'cycle'); assert.deepEqual(cycle?.planIds, ['plan']);
  assert.equal(history.length, 1); assert.equal(history[0].runId, result!.runId); assert.equal(history[0].outcome, 'executed');
  assert.match(markdown, /W5_AO_OK/); assert.equal(existsSync(cold.paths.discoveryLockFile), false);
  assert.equal(overrides.get(DiscoveryFire.deriveExecutionSessionKey(projectRoot, result!.runId!)), undefined);
  assert.equal(overrides.get(DiscoveryFire.deriveReportSessionKey(projectRoot, result!.runId!)), undefined);
  assert.equal(await readFile(join(projectRoot, 'original.txt'), 'utf8'), 'original unchanged');
});
