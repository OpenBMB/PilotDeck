import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};

for (const phase of ['before-listen', 'after-listen', 'ack-success', 'ack-refusal']) {
  test(`SDK dynamic multi-endpoint configuration ${phase} remains owned through close`, async () => {
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const nativeClose = new Map([borrowed, first, second].map(server => [server, server.close.bind(server)]));
    const nativeStart = new Map([first, second].map(server => [server, server.start.bind(server)]));
    const endpoints = new Map([[borrowed, await borrowed.start()]]);
    const entered = gate(), release = gate();
    const events = [];
    const failure = new Error('original admitted configuration refusal');
    let borrowedCloses = 0, configurations = 0, transportCloses = 0, submits = 0;
    borrowed.close = async () => { borrowedCloses++; await nativeClose.get(borrowed)(); };
    for (const server of [first, second]) {
      server.start = async () => {
        if (server === second && phase === 'before-listen') { entered.resolve(); await release.promise; }
        const endpoint = await nativeStart.get(server)(); endpoints.set(server, endpoint);
        if (server === second && phase === 'after-listen') { entered.resolve(); await release.promise; }
        return endpoint;
      };
      server.close = async () => {
        events.push(server.name + ':begin'); await nativeClose.get(server)(); events.push(server.name + ':end');
      };
    }
    const query = createQueryWithTransport('hello', { gatewayUrl: 'ws://127.0.0.1' }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_mcp_servers') {
          configurations++; entered.resolve(); await release.promise;
          if (phase === 'ack-refusal') throw failure;
          return { added: ['borrowed', 'first', 'second'], removed: [], errors: [] };
        }
        return { sessionKey: 'session' };
      },
      stream() { submits++; return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() { transportCloses++; },
    });
    try {
      await query.next();
      const configuring = query.setMcpServers({ borrowed, first, second }).catch(error => error);
      await entered.promise;
      let settled = false;
      const disposing = query[Symbol.asyncDispose]().then(() => { settled = true; });
      const repeated = query[Symbol.asyncDispose]();
      await new Promise(resolve => setImmediate(resolve));
      const settledBeforeRelease = settled;
      release.resolve();
      const result = await configuring;
      await Promise.all([disposing, repeated]);
      assert.equal(settledBeforeRelease, false);
      if (phase === 'ack-refusal') assert.equal(result, failure);
      else assert.equal(result.code, 'transport_error');
      assert.equal(configurations, phase.startsWith('ack-') ? 1 : 0);
      assert.equal(transportCloses, 1);
      assert.equal(borrowedCloses, 0);
      assert.equal(submits, 1);
      assert.equal(first.config, undefined); assert.equal(second.config, undefined);
      assert.equal(events.filter(event => event === 'first:begin').length, 1);
      assert.equal(events.filter(event => event === 'second:begin').length, 1);
      if (!phase.startsWith('ack-')) assert.deepEqual(events, ['second:begin', 'second:end', 'first:begin', 'first:end']);
      for (const server of [first, second]) await assert.rejects(fetch(endpoints.get(server).url));
      const response = await fetch(endpoints.get(borrowed).url);
      assert.equal(response.status, 406); await response.text();
      await assert.rejects(query.setMcpServers({ borrowed }), { code: 'transport_error' });
      await query[Symbol.asyncDispose]();
      assert.equal(transportCloses, 1);
      console.log('W6_SDK_DYNAMIC_MCP_CLOSE ' + JSON.stringify({ phase, settledBeforeRelease, configurations,
        transportCloses, borrowedCloses, submits, ownedCloseAttempts: 2, nativeListenersReleased: 2,
        primaryRefusalPreserved: phase === 'ack-refusal', cleanupOrder: events }));
    } finally {
      release.resolve(); await query[Symbol.asyncDispose]();
      await Promise.allSettled([...nativeClose.values()].map(close => close()));
    }
  });
}
