import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { HostedHookServer } from '../../packages/sdk/src/hook-server.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const kind of ['mcp', 'hooks']) {
  test(`SDK async disposal joins timeout-owned ${kind} cleanup without delaying timeout`, async t => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    let entered;
    const closing = new Promise(resolve => { entered = resolve; });
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const originals = new Map([borrowed, first, second].map(server => [server, server.close.bind(server)]));
    const borrowedEndpoint = await borrowed.start();
    let borrowedCloses = 0;
    let submits = 0;
    const events = [];
    let hookUrl;
    borrowed.close = async () => { borrowedCloses++; await originals.get(borrowed)(); };
    for (const server of [first, second]) {
      server.close = async () => {
        events.push(`${server.name}:begin`);
        if (server === second) { entered(); await gate; }
        await originals.get(server)(); events.push(`${server.name}:end`);
      };
    }
    const start = HostedHookServer.prototype.start;
    const close = HostedHookServer.prototype.close;
    t.mock.method(HostedHookServer.prototype, 'start', async function (...args) {
      const endpoint = await start.apply(this, args); hookUrl = endpoint.url; return endpoint;
    });
    t.mock.method(HostedHookServer.prototype, 'close', async function () {
      events.push('hooks:begin'); entered(); await gate; await close.call(this); events.push('hooks:end');
    });
    const query = createQueryWithTransport('hello', {
      gatewayUrl: 'ws://127.0.0.1', loadTimeoutMs: 100,
      ...(kind === 'mcp' ? { mcpServers: { borrowed, first, second }, thinking: { type: 'enabled' } }
        : { hooks: { PreToolUse: [{ hooks: [() => ({})] }] } }),
    }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_session_thinking') await gate;
        return { sessionKey: 'session' };
      },
      stream() { submits++; return { [Symbol.asyncIterator]() { return { next: () => gate.then(() => ({ done: true })) }; } }; },
      close() {},
    });
    // Hook start follows all awaited initialization steps; hold it after listen.
    if (kind === 'hooks') {
      t.mock.method(HostedHookServer.prototype, 'start', async function (...args) {
        const endpoint = await start.apply(this, args); hookUrl = endpoint.url; await gate; return endpoint;
      });
    }
    try {
      const error = await query.next().catch(error => error);
      assert.equal(error.code, 'timeout');
      await closing;
      const beforeRelease = [...events];
      let settled = false;
      const disposing = query[Symbol.asyncDispose]().then(() => { settled = true; });
      await new Promise(resolve => setImmediate(resolve));
      const settledEarly = settled;
      release(); await disposing;
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(settledEarly, false, 'disposal must join the cleanup detached by timeout');
      assert.equal(submits, 0);
      assert.equal(borrowedCloses, 0);
      if (kind === 'mcp') {
        assert.deepEqual(beforeRelease, ['second:begin']);
        assert.deepEqual(events, ['second:begin', 'second:end', 'first:begin', 'first:end']);
        assert.equal(first.config, undefined); assert.equal(second.config, undefined);
      } else {
        assert.ok(events.includes('hooks:end'));
        await assert.rejects(fetch(hookUrl));
      }
      const response = await fetch(borrowedEndpoint.url); assert.equal(response.status, 406); await response.text();
      assert.equal((await query.result()).status, 'result_unknown');
      console.log('W6_SDK_TIMEOUT_DRAIN ' + JSON.stringify({ kind, settledEarly, beforeRelease, events,
        submits, borrowedCloses, timeoutReturnedBeforeRelease: true }));
    } finally {
      release(); await Promise.allSettled([query[Symbol.asyncDispose]()]);
      await Promise.allSettled([...originals.values()].map(close => close()));
    }
  });
}
