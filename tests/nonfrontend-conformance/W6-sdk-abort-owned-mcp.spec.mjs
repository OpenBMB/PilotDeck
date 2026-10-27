import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const stop of ['abort', 'signal']) {
  test(`SDK initialization ${stop} releases configured owned MCP without waiting for unrelated request`, async () => {
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const originals = new Map([borrowed, first, second].map(server => [server, server.close.bind(server)]));
    const endpoint = await borrowed.start();
    let releaseRequest, enterRequest, releaseClose, enterClose;
    const requestGate = new Promise(resolve => { releaseRequest = resolve; });
    const requestEntered = new Promise(resolve => { enterRequest = resolve; });
    const closeGate = new Promise(resolve => { releaseClose = resolve; });
    const closeEntered = new Promise(resolve => { enterClose = resolve; });
    let borrowedCloses = 0, submits = 0;
    const events = [];
    borrowed.close = async () => { borrowedCloses++; await originals.get(borrowed)(); };
    for (const server of [first, second]) server.close = async () => {
      events.push(`${server.name}:begin`);
      if (server === second) { enterClose(); await closeGate; }
      await originals.get(server)(); events.push(`${server.name}:end`);
    };
    const controller = new AbortController();
    const query = createQueryWithTransport('hello', {
      gatewayUrl: 'ws://127.0.0.1', abortController: controller,
      mcpServers: { borrowed, first, second }, thinking: { type: 'enabled' },
    }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_session_thinking') { enterRequest(); await requestGate; }
        return { sessionKey: 'session' };
      },
      stream() { submits++; return { async *[Symbol.asyncIterator]() {} }; },
      close() {},
    });
    const reading = query.next().catch(error => error);
    try {
      await requestEntered;
      let stopped = false;
      let stopping;
      if (stop === 'abort') stopping = query.abort('original cancellation').then(() => { stopped = true; });
      else { controller.abort(); stopping = Promise.resolve(); }
      await new Promise(resolve => setImmediate(resolve));
      const beforeRelease = [...events];
      const stoppedEarly = stopped;
      releaseClose();
      await stopping;
      if (stop === 'signal') await query[Symbol.asyncDispose]();
      // The caller-owned request is still held. Cleanup must not depend on its settlement.
      assert.equal(first.config, undefined);
      assert.equal(second.config, undefined);
      assert.deepEqual(beforeRelease, ['second:begin']);
      assert.equal(stoppedEarly, false);
      assert.deepEqual(events, ['second:begin', 'second:end', 'first:begin', 'first:end']);
      assert.equal(borrowedCloses, 0);
      const response = await fetch(endpoint.url); assert.equal(response.status, 406); await response.text();
      assert.equal((await query.result()).status, 'aborted');
      releaseRequest(); await reading;
      await query[Symbol.asyncDispose]();
      assert.equal(submits, 0);
      assert.equal(events.length, 4);
      console.log('W6_SDK_ABORT_OWNED_MCP ' + JSON.stringify({ stop, beforeRelease, events, stoppedEarly,
        borrowedCloses, submits, requestHeldDuringCleanup: true }));
    } finally {
      releaseClose(); releaseRequest();
      await Promise.allSettled([reading, query[Symbol.asyncDispose]()]);
      await Promise.allSettled([...originals.values()].map(close => close()));
    }
  });
}
