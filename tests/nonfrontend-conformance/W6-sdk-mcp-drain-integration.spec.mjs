import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};
const call = endpoint => fetch(endpoint.url, { method: 'POST', headers: {
  'content-type': 'application/json', accept: 'application/json, text/event-stream',
  'mcp-protocol-version': '2025-03-26',
}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'held', arguments: {} } }) })
  .then(response => response.text(), error => ({ error }));

for (const mode of ['query-disposal', 'abort-reentry-restart']) {
  test(`SDK native MCP handler drain integrates with ${mode}`, async () => {
    const entered = gate(), release = gate(), aborted = gate();
    let calls = 0, handlerSettled = false, reentrantClose, restarting, restartSettled = false;
    const server = new PilotDeckMcpServerImpl({ name: 'owned', tools: [{
      name: 'held', description: 'held local handler', inputSchema: { type: 'object', properties: {} },
      async handler(_input, context) {
        calls++;
        if (calls > 1) return { content: [{ type: 'text', text: 'replacement' }] };
        context.signal.addEventListener('abort', () => {
          if (mode === 'abort-reentry-restart') {
            reentrantClose = server.close();
            restarting = server.start().then(endpoint => { restartSettled = true; return endpoint; });
          }
          aborted.resolve();
        }, { once: true });
        entered.resolve();
        try { await release.promise; return { content: [{ type: 'text', text: 'original' }] }; }
        finally { handlerSettled = true; }
      },
    }] });
    let transportCloses = 0;
    const query = mode === 'query-disposal' ? createQueryWithTransport('hello', {
      gatewayUrl: 'ws://127.0.0.1', mcpServers: { owned: server },
    }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request() { return { sessionKey: 'session' }; },
      stream() { return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() { transportCloses++; },
    }) : undefined;
    let closing, request;
    try {
      if (query) await query.next(); else await server.start();
      const endpoint = server.config;
      request = call(endpoint);
      await entered.promise;
      let closeSettled = false;
      const originalClose = query ? query[Symbol.asyncDispose]() : server.close();
      closing = originalClose.then(() => { closeSettled = true; });
      const repeated = query ? query[Symbol.asyncDispose]() : server.close();
      await aborted.promise;
      await new Promise(resolve => setImmediate(resolve));
      await new Promise(resolve => setImmediate(resolve));
      const beforeRelease = { closeSettled, restartSettled, handlerSettled };
      const hadNoEndpoint = server.config === undefined;
      release.resolve();
      await Promise.all([closing, repeated]);
      await request;
      assert.deepEqual(beforeRelease, { closeSettled: false, restartSettled: false, handlerSettled: false });
      assert.equal(hadNoEndpoint, true);
      assert.equal(handlerSettled, true);
      if (query) {
        assert.equal(transportCloses, 1);
        await query[Symbol.asyncDispose](); assert.equal(transportCloses, 1);
        assert.equal(server.config, undefined);
        await assert.rejects(fetch(endpoint.url));
        assert.equal(calls, 1);
      } else {
        assert.equal(reentrantClose, originalClose);
        await reentrantClose;
        const replacement = await restarting;
        assert.equal(restartSettled, true);
        assert.deepEqual(server.config, replacement);
        const response = await call(replacement);
        assert.equal(typeof response, 'string'); assert.match(response, /replacement/);
        assert.equal(calls, 2);
        await server.close(); assert.equal(server.config, undefined);
        await assert.rejects(fetch(replacement.url));
      }
      console.log('W6_SDK_MCP_DRAIN_INTEGRATION ' + JSON.stringify({ mode, beforeRelease, hadNoEndpoint,
        handlerSettled, transportCloses, calls, sharedReentrantClose: mode === 'abort-reentry-restart',
        replacementExecuted: mode === 'abort-reentry-restart', finalListenerReleased: true }));
    } finally {
      release.resolve(); await closing; await request; await restarting;
      await query?.[Symbol.asyncDispose](); await server.close();
    }
  });
}
