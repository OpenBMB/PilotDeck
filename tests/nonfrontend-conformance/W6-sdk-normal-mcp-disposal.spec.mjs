import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};

for (const mode of ['success', 'sync-refusal', 'async-refusal']) {
  test(`SDK normal multi-endpoint disposal ${mode} drains all owned endpoints and retains borrowed listener`, async () => {
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const third = new PilotDeckMcpServerImpl({ name: 'third', tools: [] });
    const servers = [borrowed, first, second, third];
    const nativeClose = new Map(servers.map(server => [server, server.close.bind(server)]));
    const borrowedEndpoint = await borrowed.start();
    const releaseFirst = gate(), releaseSecond = gate(), firstEntered = gate(), secondEntered = gate();
    const endpointFailure = new Error('original third endpoint close refusal');
    const transportFailure = new Error('original transport close refusal');
    const events = [];
    let borrowedCloses = 0, transportCloses = 0, submits = 0;
    borrowed.close = async () => { borrowedCloses++; await nativeClose.get(borrowed)(); };
    first.close = async () => {
      events.push('first:begin'); firstEntered.resolve(); await releaseFirst.promise;
      await nativeClose.get(first)(); events.push('first:end');
    };
    second.close = async () => {
      events.push('second:begin'); secondEntered.resolve(); await releaseSecond.promise;
      await nativeClose.get(second)(); events.push('second:end');
    };
    third.close = () => {
      events.push('third:begin');
      if (mode === 'sync-refusal') throw endpointFailure;
      return nativeClose.get(third)().then(() => {
        events.push('third:end');
        if (mode === 'async-refusal') throw endpointFailure;
      });
    };
    const query = createQueryWithTransport('hello', { gatewayUrl: 'ws://127.0.0.1',
      mcpServers: { borrowed, first, second, third } }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request() {
        return { sessionKey: 'session', runId: 'run' };
      },
      stream() { submits++; return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() { transportCloses++; if (mode !== 'success') throw transportFailure; },
    });
    try {
      await query.next();
      const endpoints = new Map(servers.map(server => [server, server.config]));
      assert.ok([...endpoints.values()].every(Boolean));
      let settled = false;
      const disposing = query[Symbol.asyncDispose]().then(() => { settled = true; }, error => { settled = true; return error; });
      const repeated = query[Symbol.asyncDispose]().catch(error => error);
      await Promise.all([firstEntered.promise, secondEntered.promise]);
      await new Promise(resolve => setImmediate(resolve));
      const beforeRelease = { settled, first: events.includes('first:begin'), second: events.includes('second:begin'),
        third: events.includes('third:begin') };
      releaseSecond.resolve();
      await new Promise(resolve => setImmediate(resolve));
      const settledWithFirstHeld = settled;
      releaseFirst.resolve();
      const result = await disposing;
      assert.deepEqual(beforeRelease, { settled: false, first: true, second: true, third: true });
      assert.equal(settledWithFirstHeld, false);
      assert.equal(await repeated, result);
      assert.equal(await query[Symbol.asyncDispose]().catch(error => error), result);
      assert.equal(transportCloses, 1);
      assert.equal(borrowedCloses, 0);
      assert.equal(events.filter(event => event.endsWith(':begin')).length, 3);
      assert.equal(first.config, undefined);
      assert.equal(second.config, undefined);
      for (const server of [first, second]) await assert.rejects(fetch(endpoints.get(server).url));
      if (mode === 'success') {
        assert.equal(result, undefined); assert.equal(third.config, undefined);
        await assert.rejects(fetch(endpoints.get(third).url));
      } else {
        assert.ok(result instanceof AggregateError);
        assert.deepEqual(result.errors, [endpointFailure, transportFailure]);
        if (mode === 'async-refusal') {
          assert.equal(third.config, undefined);
          await assert.rejects(fetch(endpoints.get(third).url));
        } else {
          assert.deepEqual(third.config, endpoints.get(third));
          const response = await fetch(endpoints.get(third).url);
          assert.equal(response.status, 406); await response.text();
        }
      }
      const response = await fetch(borrowedEndpoint.url);
      assert.equal(response.status, 406); await response.text();
      await assert.rejects(query.setMcpServers({ borrowed }));
      assert.equal(submits, 1);
      console.log('W6_SDK_NORMAL_MCP_DISPOSAL ' + JSON.stringify({ mode, beforeRelease, settledWithFirstHeld,
        transportCloses, borrowedCloses, submits, sharedFailure: mode !== 'success',
        releasedListeners: mode === 'sync-refusal' ? 2 : 3, refusedListenerRetained: mode === 'sync-refusal' }));
    } finally {
      releaseFirst.resolve(); releaseSecond.resolve();
      await Promise.allSettled([query[Symbol.asyncDispose]()]);
      await Promise.allSettled([...nativeClose.values()].map(close => close()));
    }
  });
}
