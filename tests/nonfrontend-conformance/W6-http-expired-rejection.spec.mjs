import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

for (const phase of ['discovery', 'post']) for (const readOnly of [false, true]) for (const expired of [true, false]) {
  test(`HTTP ${phase} rejection respects absolute budget (readOnly=${readOnly},expired=${expired})`, async t => {
    const manifest = { protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
      transport: 'module-http-v2', methods: ['execute'] };
    let now = 1000;
    t.mock.method(Date, 'now', () => now);
    const original = readOnly ? Object.assign(new Error('peer refused'), { code: 'PEER_REFUSED' }) : new Error('peer refused');
    let discoveries = 0, posts = 0, signal;
    const client = new HttpModuleClient({ enabled: true, ...manifest, endpoint: 'http://127.0.0.1:1',
      manifestPath: '/manifest', callPath: '/call', timeoutMs: 10000 }, async (_url, init) => {
      if (init.method === 'GET') {
        discoveries++;
        if (phase === 'post') return Response.json(manifest);
      } else posts++;
      signal = init.signal;
      if (expired) now += 10001;
      throw original;
    });
    const result = await client.call({ requestId: 'original', payload: {}, readOnly })
      .then(value => ({ value }), error => ({ error }));
    assert.ok(result.error);
    assert.equal(result.error.code, expired ? 'MODULE_TIMEOUT' : readOnly ? 'PEER_REFUSED' : 'MODULE_TRANSPORT_UNAVAILABLE');
    assert.equal(result.error.outcome, phase === 'post' && !readOnly ? 'result_unknown' : undefined);
    if (!expired && readOnly) assert.equal(result.error, original);
    assert.equal(discoveries, 1);
    assert.equal(posts, phase === 'post' ? 1 : 0);
    assert.equal(signal.aborted, false, 'the real timeout callback has not fired');
    console.log('W6_HTTP_EXPIRED_REJECTION ' + JSON.stringify({ phase, readOnly, expired,
      code: result.error.code, outcome: result.error.outcome ?? null, discoveries, posts, signalAborted: signal.aborted }));
  });
}
