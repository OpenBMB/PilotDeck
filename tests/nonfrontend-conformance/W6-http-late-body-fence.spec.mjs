import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpModuleClient } from '../../src/composition/HttpModuleClient.ts';

for (const stop of ['abort', 'timer', 'elapsed']) for (const readOnly of [false, true]) {
  test(`HTTP parsed response after ${stop} retains stopped outcome (readOnly=${readOnly})`, async t => {
    const manifest = { protocolVersion: '2.0', implementationId: 'original', contract: 'original/v1',
      transport: 'module-http-v2', methods: ['execute'] };
    let release, enter;
    const gate = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { enter = resolve; });
    let posts = 0, discoveries = 0, transportSignal, expire, timer;
    const now = Date.now(); let clock = now;
    const schedule = globalThis.setTimeout;
    if (stop === 'elapsed') t.mock.method(Date, 'now', () => clock);
    if (stop === 'timer') t.mock.method(globalThis, 'setTimeout', (callback, delay, ...args) => {
      const handle = schedule(callback, delay, ...args);
      if (delay > 9000) { expire = callback; timer = handle; }
      return handle;
    });
    const controller = new AbortController();
    const client = new HttpModuleClient({ enabled: true, ...manifest, endpoint: 'http://127.0.0.1:1',
      manifestPath: '/manifest', callPath: '/call', timeoutMs: 10000 }, async (_url, init) => {
      if (init.method === 'GET') { discoveries++; return Response.json(manifest); }
      posts++; transportSignal = init.signal;
      const request = JSON.parse(init.body);
      return { ok: true, async json() {
        enter(); await gate;
        return { kind: 'response', messageId: 'peer', inReplyTo: request.messageId,
          requestId: request.requestId, ok: true, payload: {} };
      } };
    });
    await client.manifest();
    const pending = client.call({ requestId: 'original', payload: {}, readOnly, abortSignal: controller.signal })
      .then(value => ({ value }), error => ({ error }));
    try {
      await entered;
      if (stop === 'abort') controller.abort();
      else if (stop === 'timer') { assert.equal(typeof expire, 'function'); clearTimeout(timer); expire(); }
      else clock = now + 10001;
      const signalAborted = transportSignal.aborted;
      release(); const result = await pending;
      assert.ok(result.error, 'late parsed response must not report success after local stop');
      assert.equal(result.error.code, stop === 'abort' ? 'MODULE_ABORTED' : 'MODULE_TIMEOUT');
      assert.equal(result.error.outcome, readOnly ? undefined : 'result_unknown');
      assert.equal(discoveries, 1); assert.equal(posts, 1);
      console.log('W6_HTTP_LATE_BODY_FENCE ' + JSON.stringify({ stop, readOnly, code: result.error.code,
        outcome: result.error.outcome ?? null, discoveries, posts, signalAborted }));
    } finally { release(); clearTimeout(timer); await pending; }
  });
}
