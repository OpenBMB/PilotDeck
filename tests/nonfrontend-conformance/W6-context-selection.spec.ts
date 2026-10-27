import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import type { CanonicalModelRequest } from '../../src/model/index.js';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.js';
import type { CompactionPort } from '../../src/context/index.js';
import { NullExtensionResolver, TokenAccountingRuntime } from '../../src/context/index.js';
import { NullLifecycleRuntime } from '../../src/lifecycle/index.js';
import { SessionContextRuntimeBundle } from '../../src/cli/SessionContextRuntimeBundle.js';

test('W6 instruction selection accounts for the distinct title request', { timeout: 15000 }, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'context-selection-'));
  await writeFile(join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent: { model: local/test }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    local:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models: { test: {} }
`);
  const requests: CanonicalModelRequest[] = [];
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    __testModelFactory: () => ({
      async *stream(request) {
        requests.push(structuredClone(request));
        yield { type: 'request_started', provider: request.provider, model: request.model } as const;
        yield { type: 'message_start', role: 'assistant' } as const;
        yield { type: 'text_delta', text: request.metadata?.purpose === 'session_title_generation' ? '{"title":"W6 title"}' : 'W6 answer' } as const;
        yield { type: 'message_end', finishReason: 'stop' } as const;
      },
      async complete() { return { role: 'assistant' as const, content: [], finishReason: 'stop' }; },
      getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, maxContextTokens: 128000, maxOutputTokens: 8192 }; },
      getMultimodal() { return { input: ['text'] }; },
      getProviderProtocol() { return 'openai'; },
      getProviderBaseUrl() { return undefined; },
    }),
    contextStorage: {
      instructionStorage: { async readText(path) { if (path === join(root, 'PILOTDECK.md')) return 'W6-selected-instruction'; throw new Error('missing'); }, async readDirectory() { return []; } },
      toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
    },
  });
  try {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: 'W6-context', projectKey: root, channelKey: 'test', message: 'Use instruction' })) events.push(event);
    await writeFile(join(root, 'outcome.json'), JSON.stringify({ requests, events }, null, 2));
    assert.equal(requests.filter(r => r.metadata?.purpose === 'session_title_generation').length, 1);
    const business = requests.filter(r => r.metadata?.purpose !== 'session_title_generation');
    assert.equal(business.length, 1);
    assert.match(business[0].systemPrompt ?? '', /W6-selected-instruction/);
  } finally { await local.dispose(); }
});

test('W6 direct session Context assembly rejects an unbound compaction closure', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'compaction-selection-'));
  await writeFile(join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent: { model: local/test }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    local:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models: { test: {} }
`);
  let calls = 0, disposals = 0;
  const compaction: CompactionPort = {
    async autoCompact() { calls++; throw new Error('unbound-provider-must-not-execute'); },
    buildPostCompactMessages: () => [], truncateHeadPreservingCheckpoint: messages => messages,
    dispose() { disposals++; },
  };
  const selected = new SessionContextRuntimeBundle({
    sessionKey: 'W6-compaction', projectKey: root, projectRoot: root, pilotHome: root,
    toolResultsDir: join(root, 'results'), extension: new NullExtensionResolver(),
    instructionStorage: { async readText() { throw new Error('missing'); }, async readDirectory() { return []; } },
    toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
    compaction, tokenAccounting: new TokenAccountingRuntime({ modelConfig: { providers: {} } }),
    lifecycle: new NullLifecycleRuntime(), modelProvider: 'local', modelName: 'test', maxContextTokens: 8192,
    now: () => new Date(),
  }).compose();
  let error: unknown;
  try {
    try { await selected.context.tryAutoCompact({ sessionId: 'W6-compaction', turnId: 'W6-turn', messages: [] }); }
    catch (cause) { error = cause; }
    await writeFile(join(root, 'direct-outcome.json'), JSON.stringify({ code: (error as { code?: string })?.code, calls }, null, 2));
    assert.equal(calls, 0);
    assert.equal((error as { code?: string })?.code, 'COMPACTION_SESSION_BINDING_UNAVAILABLE');
  } finally { selected.context.dispose(); selected.promptContributions.registry.dispose(); }
  assert.equal(disposals, 0, 'session Context borrows the project provider lifecycle');
});
