import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

for (const stage of ['stream', 'mirror'] as const) {
  test(`W6 SDK concurrent return fences permission after held ${stage}`, async () => {
    const entered = deferred(); const release = deferred();
    const calls: string[] = []; const appends: unknown[] = [];
    let reads = 0; let closes = 0; let permissions = 0;
    const original = { type: 'permission_request', requestId: 'original-request',
      toolName: 'original-tool', runId: 'original-run', sequence: 8 };
    const run = createQueryWithTransport('original prompt', {
      gatewayUrl: 'ws://unused.invalid', authToken: 'fixture', projectKey: 'original-project',
      async canUseTool() { permissions++; return { behavior: 'allow' }; },
      sessionStore: {
        async append(scope, entries) {
          appends.push(structuredClone({ scope, entries }));
          if (stage === 'mirror') { entered.resolve(); await release.promise; }
        },
        async load() { return []; }, async listSessions() { return []; },
      },
    }, {
      async connect() { calls.push('connect'); return { mode: 'remote', capabilities: [] }; },
      async request(method) { calls.push(method); return { sessionKey: 'original-session' }; },
      stream(method) {
        calls.push(method);
        return { [Symbol.asyncIterator]() { return {
          async next() {
            reads++;
            if (stage === 'stream') { entered.resolve(); await release.promise; }
            return { done: false as const, value: original };
          },
        }; } };
      },
      close() { closes++; },
    });
    const reading = run.next();
    let returned = false;
    try {
      await entered.promise;
      const returning = run.return!().then(value => { returned = true; return value; });
      await tick();
      assert.equal(closes, 1);
      assert.equal(returned, stage === 'stream', 'only admitted mirror work gates return');
      release.resolve();
      assert.equal((await returning).done, true);
      const item = await reading;
      assert.equal(permissions, 0, 'retired event must not invoke a permission callback');
      assert.equal(item.done, true, 'pending next must not publish a retired event');
      assert.equal(appends.length, stage === 'mirror' ? 1 : 0);
      assert.deepEqual(calls, ['connect', 'new_session', 'submit_turn']);
      assert.deepEqual(await run.result(), { status: 'result_unknown',
        recovery: { sessionId: 'original-session', runId: undefined } });
      await run.return!(); run.close();
      assert.equal(closes, 1); assert.equal(reads, 1);
    } finally {
      release.resolve(); await Promise.allSettled([reading, run.return!()]);
    }
  });
}

test('W6 SDK active permission still invokes the original callback and decision once', async () => {
  const calls: string[] = []; let permissions = 0;
  const run = createQueryWithTransport('original prompt', {
    gatewayUrl: 'ws://unused.invalid', authToken: 'fixture',
    async canUseTool(toolName, _input, context) {
      permissions++; assert.equal(toolName, 'original-tool');
      assert.equal(context.requestId, 'original-request');
      return { behavior: 'allow' };
    },
  }, {
    async connect() { return { mode: 'remote', capabilities: [] }; },
    async request(method, params) {
      calls.push(method);
      if (method === 'permission_decide') {
        assert.ok(params && typeof params === 'object' && 'requestId' in params && 'decision' in params);
        assert.equal(params.requestId, 'original-request'); assert.equal(params.decision, 'allow');
      }
      return { sessionKey: 'original-session' };
    },
    stream() { return { async *[Symbol.asyncIterator]() {
      yield { type: 'permission_request', requestId: 'original-request', toolName: 'original-tool' };
    } }; },
    close() {},
  });
  try {
    const item = await run.next();
    assert.equal(item.done, false); assert.equal(item.value.type, 'permission.requested');
    assert.equal(permissions, 1); assert.deepEqual(calls, ['new_session', 'permission_decide']);
  } finally { await run.return!(); }
});
