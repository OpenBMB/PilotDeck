import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { stringify } from 'yaml';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.js';

test('actual Gateway session factory applies knowledge restart-required selection without management growth', async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'knowledge-host-generation-'));
  let operations: Record<string, unknown> = {
    query: { method: 'POST', path: '/api/km/v1/query' },
    delete_document: { method: 'DELETE', path: '/api/km/v1/documents/{document_id}' },
  };
  const requests: any[] = [], effects: string[] = [];
  let discoveries = 0;
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/api/km/config') {
      discoveries++; res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: {}, operations })); return;
    }
    for await (const _chunk of req) { /* Observe all admitted request bytes. */ }
    effects.push(`${req.method} ${req.url}`); res.end(JSON.stringify({ hits: [], status: 'ok' }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const binding = { enabled: true, implementationId: 'knowledge-core', contract: 'knowledge-core/v1',
    transport: 'rest-http-v1', endpoint, methods: ['query', 'delete_document'], pilotDeckUserId: 'owned-test-user' };
  const config = (knowledge: unknown) => ({ schemaVersion: 1, agent: { model: 'test/test' }, router: { enabled: false },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'test-only', models: { test: {} } } } },
    modules: { knowledge, skills: { enabled: false } } });
  await writeFile(join(root, 'pilotdeck.yaml'), stringify(config(binding)));
  const model = {
    async *stream(request: any) {
      requests.push(request);
      yield { type: 'request_started', provider: request.provider, model: request.model };
      yield { type: 'message_start', role: 'assistant' };
      yield { type: 'text_delta', text: 'original selected tools observed' };
      yield { type: 'message_end', finishReason: 'stop' };
    },
    async complete() { return { role: 'assistant', content: [], finishReason: 'stop' }; },
    getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 8192 }; },
    getMultimodal() { return { input: ['text'] }; }, getProviderProtocol() { return 'openai'; }, getProviderBaseUrl() {},
  };
  const create = () => createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    env: { PILOT_HOME: root }, permissionMode: 'bypassPermissions', __testModelFactory: () => model as any });
  let local = create();
  const observed: Array<{ mode: string; tools: string[] }> = [];
  async function observeTurn(mode: string, expected: string[]) {
    const before = requests.length;
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: 'same-knowledge-session', projectKey: root,
      workspaceCwd: root, channelKey: 'test', message: mode })) events.push(event);
    assert.ok(requests.length > before, `${mode}: actual selected model called`);
    const selected = requests.slice(before).filter(request => Array.isArray(request.tools)).map(request => request.tools.map((tool: any) => tool.name)
      .filter((name: string) => name.startsWith('knowledge_')).sort());
    assert.ok(selected.length, `${mode}: actual tool-bearing model request observed`);
    for (const tools of selected) assert.deepEqual(tools, [...expected].sort(), mode);
    assert.match(JSON.stringify(events), /original selected tools observed/);
    assert.equal(effects.length, 0, 'capability reconstruction must not dispatch a knowledge operation');
    observed.push({ mode, tools: selected[0] });
  }
  let currentConfig = stringify(config(binding));
  let currentTools = ['knowledge_query'];
  async function turn(mode: string, knowledge: unknown, expected: string[]) {
    const nextConfig = stringify(config(knowledge));
    if (nextConfig !== currentConfig) {
      await writeFile(join(root, 'pilotdeck.yaml'), nextConfig);
      const reloaded = await local.gateway.reloadConfig();
      assert.equal(reloaded.activation?.status, 'restart-required', `${mode}: explicit activation boundary`);
      assert.equal(reloaded.activation?.restartRequired, true);
      await observeTurn(mode + ':old-generation-retained', currentTools);
    }
    await local.dispose();
    local = create();
    await observeTurn(mode, expected);
    currentConfig = nextConfig; currentTools = expected;
  }
  try {
    await turn('default-query-only', binding, ['knowledge_query']);
    await turn('explicit-management', { ...binding, agentMethods: ['query', 'delete_document'] }, ['knowledge_query', 'knowledge_delete_document']);
    await turn('readonly-shrink', { ...binding, agentMethods: ['query', 'delete_document'], readOnly: true }, ['knowledge_query']);
    const beforeDisable = discoveries;
    await turn('explicit-agent-disable', { ...binding, agentMethods: [] }, []);
    assert.equal(discoveries, beforeDisable, 'disabled Agent surface does not discover capabilities');
    await turn('module-disabled', { enabled: false }, []);
    assert.equal(discoveries, beforeDisable);
    operations = { query: operations.query };
    await turn('service-capability-shrink', { ...binding, agentMethods: ['query', 'delete_document'] }, ['knowledge_query']);
    operations = {};
    await turn('service-capabilities-empty', { ...binding, agentMethods: ['query', 'delete_document'] }, []);
    assert.equal(observed.filter(row => !row.mode.endsWith(':old-generation-retained')).length, 7);
    console.log(JSON.stringify({ knowledgeHostGenerations: observed, discoveries, effects: effects.length,
      originalHost: 'createLocalGateway -> ProjectRuntimeRegistry -> ProjectSessionRuntimeBundle -> createKnowledgeAgentTools',
      limit: 'restart-required config activation/old-generation retention/cold Gateway tool selection; controlled model/local HTTP; no hot-update/plugin mutation/business write' }));
  } finally {
    await local.dispose();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
