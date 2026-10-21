import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createKnowledgeModulePort } from '../../src/composition/domainPorts.js';

type Call = { messageId: string; requestId: string; operationId: string; runId: string };

test('C independent: legacy KM commands retain distinct logical identities across port instances', async () => {
  const calls: Call[] = [];
  let corruptResponse = false;
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.method === 'GET') {
      res.end(JSON.stringify({ protocolVersion: '2.0', implementationId: 'fixture',
        contract: 'staffdeck.knowledge/v1', transport: 'module-http-v2', methods: ['query', 'import_document'] }));
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString()) as Call;
    calls.push(body);
    res.end(JSON.stringify({ kind: 'response', messageId: `reply-${body.messageId}`,
      inReplyTo: body.messageId, requestId: corruptResponse ? 'another-request' : body.requestId,
      ok: true, payload: { result: { accepted: true } } }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const binding = { enabled: true as const, implementationId: 'fixture', contract: 'staffdeck.knowledge/v1',
      transport: 'module-http-v2' as const, endpoint: `http://127.0.0.1:${address.port}`,
      manifestPath: '/manifest', callPath: '/call', methods: ['query', 'import_document'] };
    const first = createKnowledgeModulePort(binding);
    const second = createKnowledgeModulePort(binding);
    for (const [port, filename] of [[first, 'one.md'], [first, 'two.md'], [second, 'three.md']] as const) {
      assert.deepEqual(await port.call('import_document', { filename, content_base64: 'eA==' }), { accepted: true });
    }
    assert.equal(calls.length, 3);
    assert.equal(new Set(calls.map(call => call.operationId)).size, 3, 'independent commands must not share an operation');
    assert.notEqual(calls[0].requestId, calls[1].requestId);
    for (const call of calls) assert.ok(call.runId && call.operationId && call.requestId);
    await assert.rejects(first.call('delete_document', {}), /not declared/);
    assert.equal(calls.length, 3, 'undeclared mutation must not be dispatched');
    corruptResponse = true;
    await assert.rejects(first.call('import_document', { filename: 'mismatch.md', content_base64: 'eA==' }));
    assert.equal(calls.length, 4, 'a mismatched response must not trigger replay');
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
