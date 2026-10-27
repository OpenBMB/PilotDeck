import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createKnowledgeAgentTools } from '../../src/composition/knowledgeAgentTools.js';
import type { ExternalModuleBinding, ModulePortSelection } from '../../src/composition/types.js';
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from '../../src/tool/index.js';
import { isPilotDeckToolResult } from '../../src/tool/protocol/result.js';

const context = {} as PilotDeckToolRuntimeContext;
function binding(endpoint = 'http://127.0.0.1:1'): ExternalModuleBinding {
  return { enabled: true, implementationId: 'selected-knowledge', contract: 'staffdeck.knowledge/v1',
    transport: 'module-http-v2', endpoint, manifestPath: '/manifest', callPath: '/call', methods: ['query', 'get_document'],
    agentMethods: ['query', 'get_document'] };
}

test('W3 Knowledge tools retain caller selection for query and operation closures without wire metadata', async t => {
  const requests: Record<string, any>[] = [];
  let discoveries = 0;
  const server = createServer(async (request, response) => {
    response.setHeader('content-type', 'application/json');
    if (request.method === 'GET') {
      discoveries++;
      response.end(JSON.stringify({ protocolVersion: '2.0', implementationId: 'selected-knowledge',
        contract: 'staffdeck.knowledge/v1', transport: 'module-http-v2', methods: ['query', 'get_document'] }));
      return;
    }
    let body = ''; for await (const chunk of request) body += chunk;
    const call = JSON.parse(body); requests.push(call);
    response.end(JSON.stringify({ kind: 'response', messageId: 'response', inReplyTo: call.messageId,
      requestId: call.requestId, ok: true, payload: { result: { operation: call.payload.operation, original: true } } }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  const originalScope = { kind: 'session' as const, id: 'original-session' };
  const selection: ModulePortSelection = { scope: originalScope, instancePolicy: 'single' };
  const tools = await createKnowledgeAgentTools(binding(`http://127.0.0.1:${address.port}`), selection);
  const selected = tools.selection!;
  assert.equal(selected.adapterId, 'module-http-v2:knowledge:call');
  assert.equal(selected.record.moduleId, 'knowledge');
  assert.equal(selected.record.implementationId, 'selected-knowledge');
  assert.deepEqual(selected.record.scope, { kind: 'session', id: 'original-session' });
  assert.equal(selected.record.instancePolicy, 'single');
  assert.deepEqual(selected.record.provides[0]!.methods, ['call']);
  assert.equal(selected.record.observation.tracking, 'incomplete');
  originalScope.id = 'later-session';
  assert.equal(selected.record.scope.id, 'original-session');
  assert.ok(Object.isFrozen(selected)); assert.ok(Object.isFrozen(selected.record.scope));
  const descriptor = Object.getOwnPropertyDescriptor(tools, 'selection')!;
  assert.equal(descriptor.enumerable, false); assert.equal(descriptor.writable, false); assert.equal(descriptor.configurable, false);
  assert.throws(() => Object.defineProperty(tools, 'selection', { value: undefined }), TypeError);
  assert.equal(discoveries, 0); assert.equal(requests.length, 0);
  const compatibleArray: PilotDeckToolDefinition[] = tools;
  assert.equal(compatibleArray, tools);
  for (const [tool, input] of [[tools[0]!, { query: 'original' }], [tools[1]!, { document_id: 'document' }]] as const) {
    const result = await tool.execute(input, context);
    assert.deepEqual(result.data, { operation: tool.name === 'knowledge_query' ? 'query' : 'get_document', original: true });
    assert.equal(tools.selection, selected);
  }
  assert.equal(discoveries, 1); assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.runId, 'knowledge');
    assert.equal(JSON.stringify(request).includes('original-session'), false);
    assert.equal(request.scope, undefined); assert.equal(request.instanceId, undefined); assert.equal(request.adapterId, undefined);
  }
  assert.deepEqual(Object.keys(tools), ['0', '1']);
  assert.equal(Reflect.get({ ...tools }, 'selection'), undefined);
});

test('W3 Knowledge Core tools retain their existing final REST Port selection and fresh instances', async t => {
  let discoveries = 0;
  const server = createServer((_request, response) => {
    discoveries++;
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ api_protocol: 'knowledge-core/v1', modules: {},
      operations: { query: { method: 'POST', path: '/api/km/v1/query' } } }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  const configured: ExternalModuleBinding = { ...binding(`http://127.0.0.1:${address.port}`), contract: 'knowledge-core/v1',
    transport: 'rest-http-v1', methods: ['query'], agentMethods: ['query'] };
  const scope: ModulePortSelection = { scope: { kind: 'operation', id: 'preflight' } };
  const first = await createKnowledgeAgentTools(configured, scope);
  const second = await createKnowledgeAgentTools(configured, scope);
  assert.equal(first.selection!.adapterId, 'rest-http-v1:knowledge:call');
  assert.deepEqual(first.selection!.record.scope, scope.scope);
  assert.equal(first.selection!.record.instancePolicy, 'parallel');
  assert.notEqual(first.selection!.record.instanceId, second.selection!.record.instanceId);
  assert.deepEqual(first.map(tool => tool.name), ['knowledge_query']);
  assert.equal(discoveries, 2);
});

test('W3 legacy and disabled Knowledge calls preserve arrays without invented selection or service access', async () => {
  const legacy = await createKnowledgeAgentTools(binding());
  assert.deepEqual(legacy.map(tool => tool.name), ['knowledge_query', 'knowledge_get_document']);
  assert.equal(legacy.selection, undefined); assert.equal(Object.hasOwn(legacy, 'selection'), false);
  const empty = await createKnowledgeAgentTools({ ...binding(), agentMethods: [] }, { scope: { kind: 'session', id: 'disabled' } });
  assert.deepEqual(empty, []); assert.equal(Object.hasOwn(empty, 'selection'), false);
  await assert.rejects(createKnowledgeAgentTools(binding(), { scope: { kind: 'session', id: '' } }), /scope.id/);
});

test('W3 full ToolPort timestamps remain required strings without adding date-format constraints', () => {
  const result = { type: 'success', toolCallId: 'original', toolName: 'remote', content: [{ type: 'text', text: 'original' }] };
  assert.equal(isPilotDeckToolResult(result), false);
  assert.equal(isPilotDeckToolResult({ ...result, startedAt: 'original' }), false);
  assert.equal(isPilotDeckToolResult({ ...result, startedAt: 'original', completedAt: 'original' }), true);
  assert.equal(isPilotDeckToolResult({ ...result, startedAt: '', completedAt: '' }), true);
});
