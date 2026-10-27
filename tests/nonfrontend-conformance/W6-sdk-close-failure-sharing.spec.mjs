import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const mode of ['transport-failure', 'signal-reentry']) {
  test(`SDK close ${mode} retains one shared drain and releases its owned endpoint`, async () => {
    const server = new PilotDeckMcpServerImpl({ name: 'owned', tools: [] });
    const close = server.close.bind(server);
    let release, entered;
    const gate = new Promise(resolve => { release = resolve; });
    const closing = new Promise(resolve => { entered = resolve; });
    let endpointCloses = 0, transportCloses = 0;
    server.close = async () => { endpointCloses++; entered(); await gate; await close(); };
    const controller = new AbortController();
    const failure = new Error('original transport close refusal');
    const query = createQueryWithTransport('hello', { gatewayUrl: 'ws://127.0.0.1', abortController: controller,
      mcpServers: { owned: server } }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request() { return { sessionKey: 'session' }; },
      stream() { return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() { transportCloses++; if (mode === 'transport-failure') throw failure; },
    });
    if (mode === 'signal-reentry') controller.signal.addEventListener('abort', () => query.close(), { once: true });
    try {
      await query.next();
      let settled = false;
      const disposing = query[Symbol.asyncDispose]().then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
      await closing;
      await new Promise(resolve => setImmediate(resolve));
      const settledEarly = settled;
      release();
      const result = await disposing;
      const repeated = await query[Symbol.asyncDispose]().catch(error => error);
      assert.equal(settledEarly, false);
      assert.equal(endpointCloses, 1);
      assert.equal(transportCloses, 1);
      assert.equal(server.config, undefined);
      if (mode === 'transport-failure') {
        assert.ok(result instanceof AggregateError);
        assert.deepEqual(result.errors, [failure]);
        assert.equal(repeated, result);
      } else { assert.equal(result, undefined); assert.equal(repeated, undefined); }
      console.log('W6_SDK_CLOSE_FAILURE_SHARING ' + JSON.stringify({ mode, settledEarly, endpointCloses,
        transportCloses, sameFailure: repeated === result, cleanupReleased: true }));
    } finally {
      release(); await Promise.allSettled([query[Symbol.asyncDispose]()]); await close();
    }
  });
}
