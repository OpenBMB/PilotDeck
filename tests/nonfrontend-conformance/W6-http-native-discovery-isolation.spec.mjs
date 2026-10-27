import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

for (const stop of ['abort', 'timeout']) {
  test(`Native HTTP cold discovery ${stop} does not retire independent manifest or dispatch mutation`, async () => {
    const manifest = { protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
      transport: 'module-http-v2', methods: ['execute'] };
    let enter, closed;
    const entered = new Promise(resolve => { enter = resolve; });
    const retired = new Promise(resolve => { closed = resolve; });
    let discoveries = 0;
    const posts = [];
    const server = createServer(async (request, response) => {
      if (request.method === 'GET') {
        discoveries++;
        if (discoveries === 1) { response.once('close', closed); enter(); return; }
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(manifest));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')); posts.push(body);
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
        kind: 'response', messageId: 'peer', inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload: {} }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const client = new HttpModuleClient({ enabled: true, ...manifest,
      endpoint: `http://127.0.0.1:${server.address().port}`, manifestPath: '/manifest', callPath: '/call',
      timeoutMs: stop === 'timeout' ? 500 : 3000 });
    const controller = new AbortController();
    const pending = client.call({ requestId: 'stopped', payload: {}, abortSignal: controller.signal })
      .then(value => ({ value }), error => ({ error }));
    try {
      await entered;
      const [first, second] = await Promise.all([client.manifest(), client.manifest()]);
      assert.deepEqual(first, manifest); assert.deepEqual(second, manifest);
      assert.notEqual(first, second); assert.notEqual(first.methods, second.methods);
      if (stop === 'abort') controller.abort();
      const { error } = await pending;
      await retired;
      assert.equal(error.code, stop === 'abort' ? 'MODULE_ABORTED' : 'MODULE_TIMEOUT');
      assert.equal(error.outcome, undefined);
      assert.equal(posts.length, 0, 'failed discovery must not dispatch its mutation');
      assert.deepEqual(await client.manifest(), manifest);
      const result = await client.call({ requestId: 'survivor', payload: {} });
      assert.equal(result.ok, true); assert.equal(posts.length, 1);
      assert.equal(posts[0].requestId, 'survivor'); assert.equal(discoveries, 2);
      console.log('W6_HTTP_NATIVE_DISCOVERY_ISOLATION ' + JSON.stringify({ stop, discoveries, posts: posts.length,
        requestIds: posts.map(row => row.requestId), errorCode: error.code, outcome: error.outcome ?? null,
        stoppedSocketClosed: true, independentManifestRetained: true }));
    } finally {
      controller.abort(); await pending;
      server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    }
  });
}
