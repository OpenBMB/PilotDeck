import assert from 'node:assert/strict';
import test from 'node:test';
import { createPilotDeckClientWithTransportFactory } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};

for (const phase of ['starting', 'acknowledgment']) {
  for (const action of ['close', 'successor']) {
    test(`SDK resource MCP ${phase} ${action} drains original acquisition and rollback`, async () => {
      const owned = new PilotDeckMcpServerImpl({ name: 'owned', tools: [] });
      const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
      const nativeStart = owned.start.bind(owned), nativeClose = owned.close.bind(owned);
      const borrowedClose = borrowed.close.bind(borrowed);
      const borrowedEndpoint = await borrowed.start();
      const entered = gate(), release = gate();
      const original = new Error('original resource configuration refusal');
      let starts = 0, closes = 0, borrowedCloses = 0, requests = 0, transportCloses = 0;
      const events = [];
      owned.start = async () => {
        starts++; events.push('start:' + starts);
        if (starts === 1 && phase === 'starting') { entered.resolve(); await release.promise; }
        return nativeStart();
      };
      owned.close = async () => { closes++; events.push('close:' + closes); await nativeClose(); };
      borrowed.close = async () => { borrowedCloses++; await borrowedClose(); };
      const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: 'ws://127.0.0.1' }, () => ({
        async connect() { return { mode: 'remote', capabilities: [] }; },
        async *stream() {},
        async request(method) {
          assert.equal(method, 'set_mcp_servers');
          requests++; events.push('request:' + requests);
          if (requests === 1) {
            if (phase === 'acknowledgment') { entered.resolve(); await release.promise; }
            if (action === 'successor') throw original;
          }
          return { added: ['owned', 'borrowed'], removed: [], errors: [] };
        },
        close() { transportCloses++; },
      }));
      let first, second, closing;
      const input = { sessionId: 'original', servers: { borrowed, owned }, strict: action === 'successor' };
      try {
        first = client.mcp.setServers(input).then(value => ({ value }), error => ({ error }));
        await entered.promise;
        if (action === 'close') {
          let settled = false;
          closing = client.close(); closing.then(() => { settled = true; });
          const again = client.close(); again.then(() => { settled = true; });
          await new Promise(resolve => setImmediate(resolve));
          const settledBeforeRelease = settled;
          const refused = await client.mcp.setServers(input).catch(error => error);
          release.resolve();
          const outcome = await first;
          await Promise.all([closing, again]);
          assert.equal(settledBeforeRelease, false, 'close must retain admitted native acquisition/request');
          assert.equal(refused.code, 'transport_error');
          assert.equal(outcome.error?.code, 'transport_error');
          assert.equal(starts, 1); assert.equal(closes, 1); assert.equal(owned.config, undefined);
          assert.equal(requests, phase === 'starting' ? 0 : 1);
          assert.equal(transportCloses, 1);
        } else {
          second = client.mcp.setServers(input).then(value => ({ value }), error => ({ error }));
          await new Promise(resolve => setImmediate(resolve));
          const beforeRelease = { starts, requests };
          release.resolve();
          assert.equal((await first).error, original);
          assert.equal((await second).error, undefined);
          assert.deepEqual(beforeRelease, { starts: 1, requests: phase === 'starting' ? 0 : 1 });
          assert.deepEqual(events, ['start:1', 'request:1', 'close:1', 'start:2', 'request:2']);
          assert.equal(closes, 1); assert.ok(owned.config);
          const response = await fetch(owned.config.url); assert.equal(response.status, 406); await response.text();
          await client.close();
          assert.equal(closes, 1, 'successful resource endpoint remains caller-owned after control close');
          const afterClose = await fetch(owned.config.url); assert.equal(afterClose.status, 406); await afterClose.text();
        }
        assert.equal(borrowedCloses, 0);
        const response = await fetch(borrowedEndpoint.url); assert.equal(response.status, 406); await response.text();
        console.log('W6_SDK_RESOURCE_MCP_LIFECYCLE ' + JSON.stringify({ phase, action, starts, closes,
          requests, transportCloses, borrowedCloses, events, admittedDrainAndRollbackRetained: true, successfulCallerOwnershipRetained: true }));
      } finally {
        release.resolve(); await first; await second; await closing; await client.close();
        await nativeClose(); await borrowedClose();
      }
    });
  }
}
