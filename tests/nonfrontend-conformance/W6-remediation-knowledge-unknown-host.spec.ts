import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { stringify } from 'yaml';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.js';
import { nodeProjectSessionStorageProvider } from '../../src/session/storage/ProjectSessionStorageProvider.js';

test('actual Gateway knowledge lost response keeps original unknown tool identity without another write', async t => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'knowledge-unknown-host-'));
  const writes: Array<{ method?: string; url?: string }> = [], requests: any[] = [], transcripts = new Set<string>();
  const server = createServer(async (req, res) => {
    if (req.url === '/api/km/config') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: {}, operations: {
        delete_document: { method: 'DELETE', path: '/api/km/v1/documents/{document_id}' },
      } })); return;
    }
    for await (const _part of req) { /* Lose only the reply after the admitted request. */ }
    writes.push({ method: req.method, url: req.url }); req.socket.destroy();
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(join(root, 'pilotdeck.yaml'), stringify({ schemaVersion: 1,
    agent: { model: 'test/test' }, router: { enabled: false },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'test-only', models: { test: {} } } } },
    modules: { knowledge: { enabled: true, implementationId: 'knowledge-core', contract: 'knowledge-core/v1',
      transport: 'rest-http-v1', endpoint: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
      methods: ['query', 'delete_document'], agentMethods: ['delete_document'], pilotDeckUserId: 'owned-test-user' } },
  }));
  const model = {
    async *stream(request: any) {
      requests.push(request);
      yield { type: 'request_started', provider: request.provider, model: request.model };
      yield { type: 'message_start', role: 'assistant' };
      if (request.metadata?.purpose !== 'session_title_generation'
        && !request.messages.some((message: any) => message.content.some((block: any) => block.type === 'tool_result'))) {
        yield { type: 'tool_call_start', id: 'original-delete-call', name: 'knowledge_delete_document' };
        yield { type: 'tool_call_end', toolCall: { id: 'original-delete-call', name: 'knowledge_delete_document',
          input: { document_id: 'owned-document', expected_updated_at: 'original-revision' } } };
        yield { type: 'message_end', finishReason: 'tool_call' }; return;
      }
      yield { type: 'text_delta', text: request.metadata?.purpose === 'session_title_generation'
        ? '{"title":"Owned unknown result"}' : 'original uncertain operation observed; no retry' };
      yield { type: 'message_end', finishReason: 'stop' };
    },
    async complete() { return { role: 'assistant', content: [], finishReason: 'stop' }; },
    getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 8192 }; },
    getMultimodal() { return { input: ['text'] }; }, getProviderProtocol() { return 'openai'; }, getProviderBaseUrl() {},
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    env: { PILOT_HOME: root }, permissionMode: 'bypassPermissions', __testModelFactory: () => model as any,
    storageProvider: { create(input) { transcripts.add(input.transcriptPath); return nodeProjectSessionStorageProvider.create(input); } } });
  try {
    const events: any[] = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: 'original-unknown-session', projectKey: root,
      channelKey: 'test', message: 'Perform the original controlled operation once.' })) events.push(event);
    assert.equal(writes.length, 1, 'transport and model continuation must not replay ambiguous write');
    assert.equal(writes[0].method, 'DELETE');
    assert.match(writes[0].url!, /owned-document/); assert.match(writes[0].url!, /expected_updated_at=original-revision/);
    const terminal = events.filter(event => event.type === 'tool_call_finished' && event.toolCallId === 'original-delete-call');
    assert.equal(terminal.length, 1, JSON.stringify(events));
    assert.equal(terminal[0].ok, false); assert.equal(terminal[0].errorCode, 'result_unknown');
    assert.equal(terminal[0].toolName, 'knowledge_delete_document');
    const rows = (await Promise.all([...transcripts].map(async file => (await readFile(file, 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse)))).flat();
    const results = rows.filter(row => row.type === 'tool_result' && row.result?.toolCallId === 'original-delete-call');
    assert.equal(results.length, 1, JSON.stringify(rows.map(row => ({ type: row.type, result: row.result }))));
    assert.equal(results[0].result.type, 'error'); assert.equal(results[0].result.error.code, 'result_unknown');
    assert.equal(results[0].result.error.details.toolCallId, 'original-delete-call');
    assert.equal(results[0].result.error.details.sessionId, 'original-unknown-session');
    assert.ok(results[0].result.error.details.turnId);
    assert.ok(requests.some(request => JSON.stringify(request.messages).includes('result_unknown')));
    await writeFile(join(process.env.W6_ARTIFACT_ROOT, `knowledge-unknown-${process.pid}.json`),
      JSON.stringify({ writes, terminal, originalResult: results[0], effectsOwner: 'controlled local service only; no real KM operation' }, null, 2));
  } finally {
    await local.dispose(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
