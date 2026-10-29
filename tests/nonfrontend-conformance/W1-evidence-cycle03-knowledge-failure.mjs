import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {writeFile} from 'node:fs/promises';
import test from 'node:test';
import {createKnowledgeAgentTools} from '../../src/composition/knowledgeAgentTools.ts';

test('W1 cycle03 factory keeps selected scope through query failure and subsequent operation', async t => {
  const calls = [];
  let discoveries = 0;
  const server = createServer(async (request, response) => {
    response.setHeader('content-type', 'application/json');
    if (request.method === 'GET') {
      discoveries++;
      response.end(JSON.stringify({protocolVersion: '2.0', implementationId: 'cycle03-knowledge',
        contract: 'staffdeck.knowledge/v1', transport: 'module-http-v2', methods: ['query', 'get_document']}));
      return;
    }
    let raw = '';
    for await (const chunk of request) raw += chunk;
    const call = JSON.parse(raw);
    calls.push(call);
    const envelope = {kind: 'response', messageId: `reply-${calls.length}`,
      inReplyTo: call.messageId, requestId: call.requestId};
    if (call.payload.operation === 'query') {
      response.statusCode = 422;
      response.end(JSON.stringify({...envelope, ok: false, code: 'CYCLE03_QUERY_REFUSED',
        error: {code: 'CYCLE03_QUERY_REFUSED', message: 'Selected query refused', retryability: 'unsafe'}}));
    } else {
      response.end(JSON.stringify({...envelope, ok: true,
        payload: {result: {document: call.payload.input.document_id, calls: calls.length}}}));
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const binding = {enabled: true, implementationId: 'cycle03-knowledge', contract: 'staffdeck.knowledge/v1',
    transport: 'module-http-v2', endpoint: `http://127.0.0.1:${address.port}`,
    manifestPath: '/manifest', callPath: '/call', methods: ['query', 'get_document'],
    agentMethods: ['query', 'get_document']};
  const scope = {kind: 'session', id: 'cycle03-original-session'};
  const tools = await createKnowledgeAgentTools(binding, {scope, instancePolicy: 'single'});
  const selected = tools.selection;
  assert.ok(selected);
  const descriptor = Object.getOwnPropertyDescriptor(tools, 'selection');
  assert.equal(descriptor.enumerable, false);
  assert.equal(descriptor.writable, false);
  assert.equal(descriptor.configurable, false);
  scope.id = 'mutated-after-construction';
  let failure;
  await assert.rejects(tools.find(tool => tool.name === 'knowledge_query').execute({query: 'cycle03'}, {}), error => {
    failure = error;
    assert.equal(error.code, 'CYCLE03_QUERY_REFUSED');
    return true;
  });
  assert.equal(tools.selection, selected);
  assert.deepEqual(selected.record.scope, {kind: 'session', id: 'cycle03-original-session'});
  const result = await tools.find(tool => tool.name === 'knowledge_get_document').execute({document_id: 'original-doc'}, {});
  assert.deepEqual(result.data, {document: 'original-doc', calls: 2});
  assert.equal(discoveries, 1);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(call => call.payload.operation), ['query', 'get_document']);
  assert.notEqual(calls[0].requestId, calls[1].requestId);
  assert.equal(tools.selection.record.instanceId, selected.record.instanceId);
  for (const call of calls) {
    assert.equal(Object.hasOwn(call, 'scope'), false);
    assert.equal(Object.hasOwn(call, 'instanceId'), false);
    assert.equal(JSON.stringify(call).includes('cycle03-original-session'), false);
    assert.equal(JSON.stringify(call).includes('mutated-after-construction'), false);
  }
  if (process.env.W1_CYCLE03_FACTS) await writeFile(process.env.W1_CYCLE03_FACTS, JSON.stringify({
    assertion: t.name, selected, descriptor: {enumerable: descriptor.enumerable,
      writable: descriptor.writable, configurable: descriptor.configurable},
    discoveries, calls, queryFailure: {code: failure.code, message: failure.message}, result: result.data,
    scope: 'Actual factory/helper with controlled local HTTP peer; no extension-session caller or external KM acceptance',
  }, null, 2) + '\n');
});
