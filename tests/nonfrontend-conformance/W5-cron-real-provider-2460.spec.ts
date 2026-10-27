import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import test from 'node:test';
import { parse } from 'yaml';
import { createModelRuntime } from '../../src/model/ModelRuntime.js';
import { parseModelConfig } from '../../src/model/config/parseModelConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import type { CronAgentGatewayPort } from '../../src/cron/runtime/CronAgentGatewayPort.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 2460 native Cron completes one real provider stream and cold history retains exact run without resend', { timeout: 55000 }, async () => {
  const secrets = parseEnv(readFileSync('/Users/a1/Desktop/.env_test', 'utf8'));
  const apiKey = secrets.PILOTDECK_MODEL_API_KEY ?? secrets.OPENAI_API_KEY; assert.ok(apiKey);
  const raw = parse(readFileSync('/Users/a1/.pilotdeck/pilotdeck.yaml', 'utf8'));
  const providerId = 'provider2', modelId = 'claude-sonnet-5';
  const original = raw.model?.providers?.[providerId];
  assert.ok(original?.models?.[modelId]); assert.equal(original.protocol, 'anthropic');
  assert.equal(original.apiKey, apiKey, 'Existing route must match the authorized environment credential');
  const configured = parseModelConfig({ providers: { [providerId]: { ...original, apiKey,
    models: { [modelId]: original.models[modelId] }, timeoutMs: 40000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 } } } });
  let sends = 0, status: number | undefined, textEvents = 0, terminalEvents = 0, closed = 0;
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 45000);
  const model = createModelRuntime(configured, { signal: controller.signal, streamTimeoutMs: 40000,
    fetch: async (input, init) => {
      assert.equal(sends, 0, 'One real HTTP send only'); sends++;
      const response = await fetch(input, init); status = response.status; return response;
    } });
  const home = await mkdtemp(join(root!, 'real-cron-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const now = new Date(), paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
  await store.putTask({ schemaVersion: 1, taskId: 'real-original', message: 'Reply with exactly OK. Do not use any tools.',
    status: 'scheduled', sessionKey: 'cron:real-original', channelKey: 'cron', projectKey, timezone: 'UTC', revision: 0,
    schedule: { type: 'once', runAt: now.toISOString() }, nextRunAt: now.toISOString(), createdAt: now.toISOString(), updatedAt: now.toISOString() });
  const gateway: CronAgentGatewayPort = {
    async *submitTurn(input) {
      assert.equal(input.runId, 'real-provider-run'); assert.equal(input.sessionKey, 'cron:real-original');
      let failed = false;
      try {
        for await (const event of model.stream({ provider: providerId, model: modelId, stream: true, maxOutputTokens: 32,
          messages: [{ role: 'user', content: [{ type: 'text', text: input.message }] }] })) {
          if (event.type === 'text_delta') { textEvents++; yield { type: 'assistant_text_delta', text: event.text }; }
          if (event.type === 'error') failed = true;
          if (event.type === 'message_end') terminalEvents++;
        }
      } catch { failed = true; }
      if (failed || !textEvents || !terminalEvents) {
        yield { type: 'error', code: 'w5_real_provider_unconfirmed', message: 'Real provider stream did not confirm completion', recoverable: false };
      } else {
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }
    },
    async abortTurn() { controller.abort(); }, async closeSession() { closed++; },
  };
  let delivered!: () => void;
  const delivery = new Promise<void>(resolve => { delivered = resolve; });
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => now, uuid: () => 'real-provider-run', skipToolCreation: true, logger: { info() {}, warn() {} },
    onResultDelivery() { delivered(); } });
  runtime.bindAgentGateway(gateway);
  try {
    await runtime.runTickOnce(); await delivery; await runtime.stop();
    const history = await new CronTaskStore(paths).listRuns();
    writeFileSync(join(root!, 'provider-safe-result.json'), JSON.stringify({ provider: providerId, model: modelId,
      protocol: 'anthropic', sends, http_status: status, text_events: textEvents, terminal_events: terminalEvents,
      closed, history: history.map(({ runId, taskId, sessionKey, outcome }) => ({ runId, taskId, sessionKey, outcome })),
      scope: 'Native Cron with controlled narrow Gateway adapter to real ModelRuntime; not full Gateway/AgentLoop',
      credentials_persisted: false, windows: 'USER_EXCLUDED_NOT_TESTED' }, null, 2) + '\n');
    assert.equal(sends, 1); assert.equal(status, 200); assert.ok(textEvents > 0); assert.ok(terminalEvents > 0);
    assert.equal(closed, 1); assert.equal(history.length, 1); assert.equal(history[0].outcome, 'completed');
    assert.equal(history[0].runId, 'real-provider-run'); assert.equal(history[0].sessionKey, 'cron:real-original');
    const before = readFileSync(paths.runHistoryFile, 'utf8');
    const cold = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, skipToolCreation: true });
    cold.bindAgentGateway({ async *submitTurn() { assert.fail('Cold query must not resend'); }, async abortTurn() {}, async closeSession() {} });
    try {
      const result = await cold.listTasks({ includeHistory: true });
      assert.equal(result.recentRuns?.length, 1); assert.equal(result.recentRuns[0].runId, 'real-provider-run');
      assert.equal(readFileSync(paths.runHistoryFile, 'utf8'), before); assert.equal(sends, 1);
    } finally { await cold.stop(); }
  } finally { clearTimeout(timer); controller.abort(); await runtime.stop(); }
});
