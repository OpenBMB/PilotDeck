import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

for (const [field, value] of [['kind', 'response'], ['method', 'cancel'], ['messageId', 'caller-message']]) {
  test(`HTTP module ${field} remains owned by client envelope`, async () => {
    const requests = [], results = [];
    let discoveries = 0;
    const manifest = { protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
      transport: 'module-http-v2', methods: ['execute'] };
    const server = createServer(async (request, response) => {
      if (request.method === 'GET') {
        discoveries++; response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(manifest)); return;
      }
      const chunks = []; for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')); requests.push(body);
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ kind: 'response',
        messageId: 'peer-' + requests.length, inReplyTo: body.messageId, requestId: body.requestId,
        ok: true, payload: { original: body.payload } }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const client = new HttpModuleClient({ enabled: true, ...manifest, endpoint: `http://127.0.0.1:${server.address().port}`,
      manifestPath: '/manifest', callPath: '/call', timeoutMs: 3000 });
    try {
      for (const readOnly of [false, true]) {
        const input = { [field]: value, requestId: 'request-' + readOnly, operationId: 'original-operation',
          runId: 'original-run', module: 'capability', payload: { name: 'read', input: { original: true } },
          recordFailure: false, readOnly };
        const before = structuredClone(input);
        results.push(await client.call(input).then(result => ({ result }), error => ({ error })));
        assert.deepEqual(input, before);
      }
      assert.ok(results.every(row => !row.error), results.map(row => row.error?.message).join(';'));
      assert.equal(discoveries, 1); assert.equal(requests.length, 2);
      assert.deepEqual(requests.map(row => [row.kind, row.method]), [['request', 'module_call'], ['request', 'module_call']]);
      assert.deepEqual(requests.map(row => row.messageId), ['module-http-1', 'module-http-2']);
      for (const [index, request] of requests.entries()) {
        assert.equal(request.requestId, 'request-' + Boolean(index));
        assert.equal(request.operationId, 'original-operation'); assert.equal(request.runId, 'original-run');
        assert.equal(request.module, 'capability');
        assert.deepEqual(request.payload, { name: 'read', input: { original: true } });
        for (const key of ['recordFailure', 'readOnly', 'abortSignal']) assert.equal(Object.hasOwn(request, key), false);
        assert.equal(results[index].result.inReplyTo, request.messageId);
        assert.deepEqual(results[index].result.payload.original, request.payload);
      }
      console.log('W6_HTTP_ENVELOPE_IDENTITY ' + JSON.stringify({ field, discoveries, posts: requests.length,
        messageIds: requests.map(row => row.messageId), originalBusinessIdentityRetained: true, callerUnchanged: true }));
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
}
