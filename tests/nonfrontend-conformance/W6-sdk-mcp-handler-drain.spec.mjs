import assert from 'node:assert/strict';
import test from 'node:test';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};

for (const mode of ['success', 'rejection', 'timeout']) {
  test(`SDK native MCP close drains original ${mode} handler after signalling abort`, async () => {
    const entered = gate(), release = gate(), aborted = gate();
    let handlerSettled = false, observedSignal, calls = 0;
    const originalFailure = new Error('original handler refusal');
    const server = new PilotDeckMcpServerImpl({ name: 'drain', ...(mode === 'timeout' ? { timeout: 20 } : {}), tools: [{
      name: 'held', description: 'held local handler', inputSchema: { type: 'object', properties: {} },
      async handler(_input, context) {
        calls++; observedSignal = context.signal;
        context.signal.addEventListener('abort', () => aborted.resolve(), { once: true });
        entered.resolve();
        try {
          await release.promise;
          if (mode === 'rejection') throw originalFailure;
          return { content: [{ type: 'text', text: 'settled' }] };
        } finally { handlerSettled = true; }
      },
    }] });
    const endpoint = await server.start();
    const request = fetch(endpoint.url, { method: 'POST', headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-03-26',
    }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'held', arguments: {} } }) })
      .then(response => response.text(), error => ({ error }));
    let closing;
    try {
      await entered.promise;
      if (mode === 'timeout') {
        const response = await request;
        assert.equal(typeof response, 'string'); assert.match(response, /timed out/);
        await aborted.promise;
      }
      let settled = false;
      closing = server.close().then(() => { settled = true; });
      const repeated = server.close();
      await aborted.promise;
      await new Promise(resolve => setImmediate(resolve));
      await new Promise(resolve => setImmediate(resolve));
      const settledBeforeHandler = settled;
      assert.equal(observedSignal.aborted, true);
      assert.equal(handlerSettled, false);
      release.resolve();
      await Promise.all([closing, repeated]);
      await request;
      assert.equal(settledBeforeHandler, false, 'Socket closure or tool timeout must not certify original handler drain.');
      assert.equal(handlerSettled, true);
      assert.equal(calls, 1);
      assert.equal(server.config, undefined);
      await assert.rejects(fetch(endpoint.url));
      console.log('W6_SDK_MCP_HANDLER_DRAIN ' + JSON.stringify({ mode, settledBeforeHandler,
        handlerSettled, calls, aborted: observedSignal.aborted, listenerReleased: true }));
    } finally {
      release.resolve(); await closing; await server.close(); await request;
    }
  });
}
