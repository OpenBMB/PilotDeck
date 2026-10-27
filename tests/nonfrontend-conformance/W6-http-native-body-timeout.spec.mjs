import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

for (const readOnly of [false, true]) {
  test(`Native HTTP body timeout preserves independent calls (readOnly=${readOnly})`, async () => {
    const manifest = { protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
      transport: 'module-http-v2', methods: ['execute'] };
    let enter, close;
    const entered = new Promise(resolve => { enter = resolve; });
    const closed = new Promise(resolve => { close = resolve; });
    let discoveries = 0;
    const posts = [];
    const signals = new Map();
    const server = createServer(async (request, response) => {
      if (request.method === 'GET') {
        discoveries++;
        response.end(JSON.stringify(manifest));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      posts.push(body);
      response.writeHead(200, { 'content-type': 'application/json' });
      if (body.requestId === 'timed-out') {
        response.once('close', close);
        response.write('{"kind":"response",');
        enter();
        return;
      }
      response.end(JSON.stringify({ kind: 'response', messageId: 'peer', inReplyTo: body.messageId,
        requestId: body.requestId, ok: true, payload: { original: body.requestId } }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const caller = new AbortController();
    const client = new HttpModuleClient({ enabled: true, ...manifest, timeoutMs: 1000,
      endpoint: `http://127.0.0.1:${server.address().port}`, manifestPath: '/manifest', callPath: '/call' },
    async (url, init) => {
      if (init.method === 'POST') signals.set(JSON.parse(init.body).requestId, init.signal);
      return fetch(url, init);
    });
    const pending = [];
    try {
      await client.manifest();
      const stopped = client.call({ requestId: 'timed-out', payload: {}, readOnly, abortSignal: caller.signal })
        .then(value => ({ value }), error => ({ error }));
      pending.push(stopped);
      await entered;
      const survivor = client.call({ requestId: 'survivor', payload: {} });
      pending.push(survivor);
      assert.deepEqual((await survivor).payload, { original: 'survivor' });
      const result = await stopped;
      assert.ok(result.error);
      assert.equal(result.error.code, 'MODULE_TIMEOUT');
      assert.equal(result.error.outcome, readOnly ? undefined : 'result_unknown');
      await closed;
      assert.equal(caller.signal.aborted, false);
      assert.equal(signals.get('timed-out').aborted, true);
      assert.equal(signals.get('survivor').aborted, false);
      assert.equal(posts.length, 2, 'timeout must not replay the admitted request');
      assert.deepEqual(await client.manifest(), manifest);
      const later = client.call({ requestId: 'later', payload: {} });
      pending.push(later);
      assert.deepEqual((await later).payload, { original: 'later' });
      assert.equal(signals.get('later').aborted, false);
      assert.equal(discoveries, 1);
      assert.deepEqual(posts.map(row => row.requestId), ['timed-out', 'survivor', 'later']);
      assert.equal(new Set(posts.map(row => row.messageId)).size, 3);
      console.log('W6_HTTP_NATIVE_BODY_TIMEOUT ' + JSON.stringify({ readOnly, discoveries, posts: posts.length,
        requestIds: posts.map(row => row.requestId), code: result.error.code,
        outcome: result.error.outcome ?? null, stoppedSocketClosed: true, callerAborted: caller.signal.aborted,
        survivorSignalAborted: signals.get('survivor').aborted, laterSignalAborted: signals.get('later').aborted }));
    } finally {
      caller.abort();
      server.closeAllConnections();
      await Promise.allSettled(pending);
      await new Promise(resolve => server.close(resolve));
    }
  });
}
