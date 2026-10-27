import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

const binding = endpoint => ({ enabled: true, implementationId: 'original', contract: 'original/v1',
  transport: 'module-http-v2', endpoint, manifestPath: '/manifest', callPath: '/call', methods: ['execute'], timeoutMs: 3000 });
const manifest = { protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
  transport: 'module-http-v2', methods: ['execute'] };
const gate = () => {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
};

for (const readOnly of [false, true]) {
  test(`HTTP failure outcome retains admitted readOnly during cold discovery (readOnly=${readOnly})`, async () => {
    const entered = gate(); const release = gate(); let discoveries = 0; const requests = [];
    const server = createServer(async (request, response) => {
      if (request.method === 'GET') {
        discoveries++; entered.release(); await release.promise;
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(manifest));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')); requests.push(body);
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ kind: 'response',
        messageId: 'peer', inReplyTo: 'foreign-request', requestId: body.requestId, ok: true, payload: {} }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const client = new HttpModuleClient(binding(`http://127.0.0.1:${server.address().port}`));
    const input = { requestId: 'original', payload: {}, readOnly };
    const pending = client.call(input).then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise; input.readOnly = !readOnly; release.release();
      const result = await pending;
      assert.ok('error' in result);
      assert.equal(result.error.code, 'MODULE_PROTOCOL_INCOMPATIBLE');
      assert.equal(result.error.message, 'Module response correlation does not match the request.');
      assert.equal(result.error.outcome, readOnly ? undefined : 'result_unknown');
      assert.equal(discoveries, 1); assert.equal(requests.length, 1);
      assert.equal(Object.hasOwn(requests[0], 'readOnly'), false);
      console.log('W6_HTTP_INPUT_FAILURE_SNAPSHOT ' + JSON.stringify({ readOnly, callerReadOnly: input.readOnly,
        code: result.error.code, outcome: result.error.outcome ?? null, discoveries, posts: requests.length }));
    } finally { release.release(); await pending; server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
}

test('HTTP unserializable input fails before cold discovery or remote dispatch', async () => {
  let requests = 0;
  const client = new HttpModuleClient(binding('http://127.0.0.1:1'), async () => {
    requests++; return Response.json(manifest);
  });
  const payload = {}; payload.self = payload;
  await assert.rejects(client.call({ requestId: 'circular', payload }), error => error instanceof TypeError
    && error.code === undefined && error.outcome === undefined);
  assert.equal(requests, 0); assert.equal(payload.self, payload);
  console.log('W6_HTTP_INPUT_SERIALIZATION ' + JSON.stringify({ requests, originalPayloadUnchanged: payload.self === payload }));
});
