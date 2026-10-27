import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import test from 'node:test';
import {createRuntimeModulePorts} from '../../dist/src/composition/runtimePorts.js';

const initial = {name: 'initial', description: 'Initial catalog', inputSchema: {type: 'object'}};
const valid = {name: 'lookup', kind: 'agent', description: 'Lookup', input_schema: {type: 'object', properties: {query: {type: 'string'}}},
  readOnly: true, concurrencySafe: true, requiresUserInteraction: true, requiredRuntimeCapabilities: ['plan_workflow']};

async function withPeer(catalog, methods, run) {
  const requests = [];
  const server = createServer(async (req, res) => {
    try {
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') {
        requests.push({method: 'GET'});
        res.end(JSON.stringify({protocolVersion: '2.0', implementationId: 'catalog-peer', contract: 'pilotdeck.tools/v1',
          transport: 'module-http-v2', methods}));
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      requests.push({method: 'POST', operation: body.payload.operation});
      res.end(JSON.stringify({kind: 'response', messageId: 'reply-' + body.messageId, inReplyTo: body.messageId,
        requestId: body.requestId, ok: true, payload: {tools: catalog}}));
    } catch (error) { res.destroy(error); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const tools = createRuntimeModulePorts({tools: {enabled: true, implementationId: 'catalog-peer', contract: 'pilotdeck.tools/v1',
      transport: 'module-http-v2', endpoint: `http://127.0.0.1:${server.address().port}`, manifestPath: '/manifest',
      callPath: '/call', methods, tools: [initial]}}, 'catalog-session').tools;
    await run(tools, requests);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('combined compiled HTTP catalog refresh retains descriptor policy and selected schema', async () => {
  await withPeer([valid], ['execute', 'list_tools'], async (tools, requests) => {
    assert.deepEqual(tools.list().map(tool => tool.name), ['initial']);
    const catalog = await tools.refresh();
    assert.deepEqual(catalog.map(tool => tool.name), ['lookup']);
    assert.deepEqual(tools.list(), catalog);
    assert.equal(catalog[0].kind, 'agent');
    assert.deepEqual(catalog[0].inputSchema, valid.input_schema);
    assert.equal(catalog[0].isReadOnly({}), true);
    assert.equal(catalog[0].isConcurrencySafe({}), true);
    assert.equal(catalog[0].requiresUserInteraction({}), true);
    assert.deepEqual(new Set(catalog[0].requiredRuntimeCapabilities), new Set(['plan_workflow', 'subagent_fork', 'user_interaction']));
    assert.deepEqual(requests, [{method: 'GET'}, {method: 'POST', operation: 'list_tools'}]);
  });
});

for (const [name, catalog] of [['malformed', [{}]], ['duplicate', [valid, valid]]]) {
  test(`combined compiled HTTP ${name} catalog refuses publication`, async () => {
    await withPeer(catalog, ['execute', 'list_tools'], async (tools, requests) => {
      const before = tools.list();
      await assert.rejects(tools.refresh(), /invalid or duplicate tool descriptor/);
      assert.deepEqual(tools.list(), before);
      assert.equal(requests.filter(request => request.method === 'POST').length, 1);
    });
  });
}

test('combined compiled HTTP execute-only selection exposes no refresh and sends no discovery', async () => {
  await withPeer([valid], ['execute'], async (tools, requests) => {
    assert.equal(tools.refresh, undefined);
    assert.deepEqual(tools.list().map(tool => tool.name), ['initial']);
    assert.deepEqual(requests, []);
  });
});
