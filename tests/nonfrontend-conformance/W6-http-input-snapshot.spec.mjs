import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

for (const readOnly of [false, true]) {
  test(`HTTP cold discovery preserves admitted input snapshot (readOnly=${readOnly})`, async () => {
    const entered = gate();
    const release = gate();
    const requests = [];
    const manifest = { protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
      transport: 'module-http-v2', methods: ['execute'] };
    let discovery = 0;
    const server = createServer(async (request, response) => {
      if (request.method === 'GET') {
        discovery++; entered.release(); await release.promise;
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(manifest));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      requests.push(body);
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ kind: 'response',
        messageId: 'peer', inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload: {} }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const client = new HttpModuleClient({ enabled: true, ...manifest,
      endpoint: `http://127.0.0.1:${server.address().port}`, manifestPath: '/manifest', callPath: '/call', timeoutMs: 3000 });
    const originalController = new AbortController();
    const replacementController = new AbortController();
    const input = { runId: 'original-run', operationId: 'original-operation', requestId: 'original-request',
      module: 'capability', payload: { name: 'original-tool', input: { value: 'original-value' } },
      readOnly, abortSignal: originalController.signal };
    const captured = structuredClone({ ...input, abortSignal: undefined });
    const pending = client.call(input).then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise;
      input.requestId = 'replacement-request'; input.runId = 'replacement-run'; input.operationId = 'replacement-operation';
      input.payload.name = 'replacement-tool'; input.payload.input.value = 'replacement-value';
      input.readOnly = !readOnly; input.abortSignal = replacementController.signal;
      replacementController.abort();
      release.release();
      const result = await pending;
      assert.ok('value' in result, result.error?.message);
      assert.equal(result.value.requestId, captured.requestId);
      assert.equal(discovery, 1); assert.equal(requests.length, 1);
      const { readOnly: _local, abortSignal: _signal, ...wire } = captured;
      assert.deepEqual(requests[0], { kind: 'request', method: 'module_call', messageId: requests[0].messageId, ...wire });
      assert.equal(originalController.signal.aborted, false);
      console.log('W6_HTTP_INPUT_SNAPSHOT ' + JSON.stringify({ readOnly, request: requests[0], discovery,
        replacementSignalIgnored: true, callerPayload: input.payload }));
    } finally {
      release.release(); originalController.abort();
      await pending;
      server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    }
  });
}

test('HTTP response correlation uses admitted request identity after dispatch', async () => {
  const entered = gate(); const release = gate();
  let body;
  const client = new HttpModuleClient({ enabled: true, implementationId: 'original', contract: 'original/v1',
    transport: 'module-http-v2', endpoint: 'http://127.0.0.1:1', manifestPath: '/manifest', callPath: '/call',
    methods: ['execute'], timeoutMs: 3000 }, async (_url, init) => {
    if (init.method === 'GET') return Response.json({ protocolVersion: '2.0', implementationId: 'original',
      contract: 'original/v1', transport: 'module-http-v2', methods: ['execute'] });
    body = JSON.parse(init.body); entered.release(); await release.promise;
    return Response.json({ kind: 'response', messageId: 'peer', inReplyTo: body.messageId,
      requestId: body.requestId, ok: true, payload: {} });
  });
  const input = { requestId: 'original-request', payload: { original: true } };
  const pending = client.call(input).then(value => ({ value }), error => ({ error }));
  try {
    await entered.promise; input.requestId = 'replacement-request'; release.release();
    const result = await pending;
    assert.ok('value' in result, result.error?.message);
    assert.equal(result.value.requestId, 'original-request');
    console.log('W6_HTTP_CORRELATION_SNAPSHOT ' + JSON.stringify({ sent: body.requestId,
      received: result.value.requestId, caller: input.requestId }));
  } finally { release.release(); await pending; }
});
