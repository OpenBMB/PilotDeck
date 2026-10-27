import assert from 'node:assert/strict';
import test from 'node:test';
import { createPilotDeckClientWithTransportFactory } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

const gate = () => {
  let resolve;
  return { promise: new Promise(done => { resolve = done; }), resolve: () => resolve() };
};

for (const phase of ['queued-close', 'connect-close', 'close-refusal']) {
  test(`SDK resource MCP stop suffix ${phase} retains original drain and no retired dispatch`, async () => {
    const owned = new PilotDeckMcpServerImpl({ name: 'owned', tools: [] });
    const queued = new PilotDeckMcpServerImpl({ name: 'queued', tools: [] });
    const nativeStart = owned.start.bind(owned), nativeClose = owned.close.bind(owned);
    const queuedStart = queued.start.bind(queued), queuedClose = queued.close.bind(queued);
    const entered = gate(), release = gate();
    const refusal = new Error('original control close refusal');
    let starts = 0, closes = 0, queuedStarts = 0, requests = 0, transportCloses = 0;
    let client, reentrant;
    owned.start = async () => {
      starts++;
      if (phase !== 'connect-close') { entered.resolve(); await release.promise; }
      return nativeStart();
    };
    owned.close = async () => { closes++; await nativeClose(); };
    queued.start = async () => { queuedStarts++; return queuedStart(); };
    client = createPilotDeckClientWithTransportFactory({ gatewayUrl: 'ws://127.0.0.1' }, () => ({
      async connect() {
        if (phase === 'connect-close') { entered.resolve(); await release.promise; }
        return { mode: 'remote', capabilities: [] };
      },
      async *stream() {},
      async request() { requests++; return { added: [], removed: [], errors: [] }; },
      close() {
        transportCloses++;
        if (phase === 'close-refusal') {
          reentrant = client.close().then(() => ({ ok: true }), error => ({ error }));
          throw refusal;
        }
      },
    }));
    let first, second, closing;
    try {
      first = client.mcp.setServers({ sessionId: 'first', servers: { owned } }).then(value => ({ value }), error => ({ error }));
      await entered.promise;
      if (phase === 'queued-close') second = client.mcp.setServers({ sessionId: 'second', servers: { queued } }).catch(error => error);
      let settled = false;
      closing = client.close().then(() => ({ ok: true }), error => ({ error }));
      closing.then(() => { settled = true; });
      const again = client.close().then(() => ({ ok: true }), error => ({ error }));
      await new Promise(resolve => setImmediate(resolve));
      const settledBeforeRelease = settled;
      release.resolve();
      const outcome = await first;
      const closeResult = await closing;
      const againResult = await again;
      assert.equal(settledBeforeRelease, false);
      assert.equal(outcome.error?.code, 'transport_error');
      assert.equal(requests, 0, 'retired configuration must not dispatch after held connect resolves');
      assert.equal(starts, 1); assert.equal(closes, 1); assert.equal(queuedStarts, 0);
      assert.equal(owned.config, undefined); assert.equal(queued.config, undefined);
      assert.equal(transportCloses, 1);
      if (second) assert.equal((await second).code, 'transport_error');
      if (phase === 'close-refusal') {
        assert.equal(closeResult.error, refusal); assert.equal(againResult.error, refusal);
        assert.equal((await reentrant).error, refusal);
        assert.equal(await client.close().catch(error => error), refusal);
      } else { assert.equal(closeResult.ok, true); assert.equal(againResult.ok, true); }
      console.log('W6_SDK_RESOURCE_MCP_STOP_SUFFIX ' + JSON.stringify({ phase, starts, closes, queuedStarts,
        requests, transportCloses, settledBeforeRelease, originalCloseOutcomeRetained: true }));
    } finally {
      release.resolve(); await first; await second; await closing; await reentrant;
      await client.close().catch(() => undefined); await nativeClose(); await queuedClose();
    }
  });
}
