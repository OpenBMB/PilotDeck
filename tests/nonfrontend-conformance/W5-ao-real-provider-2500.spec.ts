import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import test from 'node:test';
import { parse } from 'yaml';
import { createModelRuntime } from '../../src/model/ModelRuntime.js';
import { parseModelConfig } from '../../src/model/config/parseModelConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { AlwaysOnAgentGatewayPort } from '../../src/always-on/runtime/AlwaysOnAgentGatewayPort.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 2500 native Always-On real provider execution and report tool preserve original plan cycle and cold report', { timeout: 55000 }, async () => {
  const secrets = parseEnv(readFileSync('/Users/a1/Desktop/.env_test', 'utf8'));
  const apiKey = secrets.PILOTDECK_MODEL_API_KEY ?? secrets.OPENAI_API_KEY; assert.ok(apiKey);
  const raw = parse(readFileSync('/Users/a1/.pilotdeck/pilotdeck.yaml', 'utf8'));
  const provider = 'provider2', modelId = 'claude-sonnet-5', original = raw.model?.providers?.[provider];
  assert.ok(original?.models?.[modelId]); assert.equal(original.protocol, 'anthropic'); assert.equal(original.apiKey, apiKey);
  const configured = parseModelConfig({ providers: { [provider]: { ...original, apiKey,
    models: { [modelId]: original.models[modelId] }, timeoutMs: 20000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 } } } });
  let sends = 0, reportCalls = 0; const statuses: number[] = [], phases: string[] = [], closes: string[] = [];
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 45000);
  const model = createModelRuntime(configured, { signal: controller.signal, streamTimeoutMs: 20000,
    fetch: async (input, init) => { assert.ok(sends < 2, 'Two real HTTP sends maximum'); sends++;
      const response = await fetch(input, init); statuses.push(response.status); return response; } });
  const home = await mkdtemp(join(root!, 'real-ao-')), projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  const now = new Date();
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Controlled provider check\nReply with exactly OK without using tools or modifying files.');
  await storage.planStore.upsert({ id: 'plan', title: 'Controlled provider check', createdAt: now.toISOString(), status: 'ready',
    summary: 'Reply OK', rationale: 'Minimum authorized provider consumer', dedupeKey: 'real-provider', sourceRunId: 'seed', planFilePath });
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, uuid: () => 'real-ao-parent',
    logger: { info() {}, warn() {} } });
  const reportTool = runtime.getTools().find(tool => tool.name === 'always_on_report'); assert.ok(reportTool);
  const gateway: AlwaysOnAgentGatewayPort = {
    async *submitTurn(input) {
      phases.push(input.runId); const reporting = input.runId.endsWith('.report'); let text = '', terminal = false, failed = false;
      const message = reporting ? 'Call always_on_report exactly once with content: # Provider report\n\n## Notes\nThe controlled execution returned OK. Do not use other tools.'
        : 'Reply with exactly OK. Do not use tools or modify files.';
      for await (const event of model.stream({ provider, model: modelId, stream: true, maxOutputTokens: reporting ? 180 : 32,
        messages: [{ role: 'user', content: [{ type: 'text', text: message }] }],
        ...(reporting ? { tools: [{ name: reportTool!.name, description: reportTool!.description, inputSchema: reportTool!.inputSchema }], toolChoice: 'required' as const } : {}) })) {
        if (event.type === 'text_delta') { text += event.text; yield { type: 'assistant_text_delta', text: event.text }; }
        if (event.type === 'error') failed = true;
        if (event.type === 'message_end') terminal = true;
        if (event.type === 'tool_call_end') {
          assert.equal(reporting, true); assert.equal(event.toolCall.name, 'always_on_report');
          await reportTool!.execute(event.toolCall.input, { sessionId: input.sessionKey } as never); reportCalls++;
        }
      }
      assert.equal(failed, false); assert.equal(terminal, true);
      if (reporting) assert.equal(reportCalls, 1); else assert.ok(text.length > 0);
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { controller.abort(); }, async closeSession(input) { closes.push(input.sessionKey); },
  };
  runtime.bindAgentGateway(gateway);
  try {
    const result = await runtime.rerunPlan({ projectKey, planId: 'plan' }); await runtime.stop();
    const plan = await storage.planStore.getRecord('plan'), cycle = await storage.cycleStore.getRecord('cycle');
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    writeFileSync(join(root!, 'provider-safe-result.json'), JSON.stringify({ provider, model: modelId, protocol: 'anthropic', sends,
      http_statuses: statuses, phases, report_calls: reportCalls, closes: closes.length, run_id: result.runId,
      error_code: result.error?.code, plan_status: plan?.status, cycle_id: plan?.workCycleId,
      history: history.map(({ runId, outcome, planId, workCycleId }) => ({ runId, outcome, planId, workCycleId })),
      credentials_persisted: false, scope: 'Native Always-On through controlled narrow Gateway model/tool adapter, not full AgentLoop' }, null, 2) + '\n');
    assert.equal(result.error, undefined); assert.equal(result.runId, 'real-ao-parent'); assert.equal(sends, 2);
    assert.deepEqual(statuses, [200, 200]); assert.deepEqual(phases, ['real-ao-parent.execute', 'real-ao-parent.report']);
    assert.equal(reportCalls, 1); assert.equal(closes.length, 2); assert.equal(new Set(closes).size, 2);
    assert.equal(plan?.status, 'completed'); assert.equal(plan?.workCycleId, 'cycle'); assert.deepEqual(cycle?.planIds, ['plan']);
    assert.equal(history.length, 1); assert.equal(history[0].runId, result.runId); assert.equal(history[0].outcome, 'executed');
    const report = await readFile(join(storage.paths.reportsDir, result.runId + '.md'), 'utf8'); assert.match(report, /controlled execution returned OK/);
    assert.equal(runtime.getSessionOverrides().get(closes[0]), undefined); assert.equal(runtime.getSessionOverrides().get(closes[1]), undefined);
    assert.equal(sends, 2);
  } finally { clearTimeout(timer); controller.abort(); await runtime.stop(); }
});
