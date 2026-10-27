import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};

for (const phase of ['starting', 'acknowledgment']) {
  test(`SDK Query serializes overlapping MCP configuration during ${phase} and retains successor ownership`, async () => {
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const owned = new PilotDeckMcpServerImpl({ name: 'owned', tools: [] });
    const nativeClose = new Map([borrowed, owned].map(server => [server, server.close.bind(server)]));
    const nativeStart = owned.start.bind(owned);
    const borrowedEndpoint = await borrowed.start();
    const entered = gate(), release = gate();
    const failure = new Error('original first configuration refusal');
    const endpoints = [], events = [];
    let starts = 0, ownedCloses = 0, borrowedCloses = 0, configurations = 0, transportCloses = 0;
    owned.start = async () => {
      starts++; events.push('start:' + starts);
      if (starts === 1 && phase === 'starting') { entered.resolve(); await release.promise; }
      const endpoint = await nativeStart(); endpoints.push(endpoint); return endpoint;
    };
    owned.close = async () => { ownedCloses++; events.push('close:' + ownedCloses); await nativeClose.get(owned)(); };
    borrowed.close = async () => { borrowedCloses++; await nativeClose.get(borrowed)(); };
    const query = createQueryWithTransport('hello', { gatewayUrl: 'ws://127.0.0.1', strictMcpConfig: true }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_mcp_servers') {
          configurations++; events.push('configure:' + configurations);
          if (configurations === 1) {
            if (phase === 'acknowledgment') { entered.resolve(); await release.promise; }
            throw failure;
          }
          return { added: ['borrowed', 'owned'], removed: [], errors: [] };
        }
        return { sessionKey: 'session' };
      },
      stream() { return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() { transportCloses++; },
    });
    try {
      await query.next();
      const first = query.setMcpServers({ borrowed, owned }).catch(error => error);
      await entered.promise;
      const second = query.setMcpServers({ borrowed, owned });
      const secondOutcome = second.then(result => ({ result }), error => ({ error }));
      await new Promise(resolve => setImmediate(resolve));
      const beforeRelease = { starts, configurations };
      release.resolve();
      assert.equal(await first, failure);
      const outcome = await secondOutcome;
      assert.equal(outcome.error, undefined);
      assert.deepEqual(beforeRelease, { starts: 1, configurations: phase === 'starting' ? 0 : 1 });
      assert.equal(configurations, 2);
      assert.equal(starts, 2);
      assert.equal(ownedCloses, 1, 'only failed first configuration rolls back before final close');
      assert.deepEqual(events, ['start:1', 'configure:1', 'close:1', 'start:2', 'configure:2']);
      assert.ok(owned.config, 'successful successor must keep its owned native listener');
      const response = await fetch(owned.config.url);
      assert.equal(response.status, 406); await response.text();
      await assert.rejects(fetch(endpoints[0].url));
      await query[Symbol.asyncDispose]();
      assert.equal(ownedCloses, 2);
      assert.equal(borrowedCloses, 0);
      assert.equal(transportCloses, 1);
      await assert.rejects(fetch(endpoints.at(-1).url));
      const borrowedResponse = await fetch(borrowedEndpoint.url);
      assert.equal(borrowedResponse.status, 406); await borrowedResponse.text();
      console.log('W6_SDK_MCP_CONFIGURATION_SERIAL ' + JSON.stringify({ phase, beforeRelease, events,
        starts, configurations, ownedCloses, borrowedCloses, transportCloses,
        originalFailurePreserved: true, successfulSuccessorListenerRetained: true, finalOwnedListenersReleased: true }));
    } finally {
      release.resolve(); await query[Symbol.asyncDispose]();
      await Promise.allSettled([...nativeClose.values()].map(close => close()));
    }
  });
}
