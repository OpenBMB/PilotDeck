import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { HostedHookServer } from '../../packages/sdk/src/hook-server.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';
import { PilotDeckError } from '../../packages/sdk/src/types.js';

for (const point of ['thinking', 'prompt', 'submit']) {
  test(`SDK ${point} initialization refusal releases prior owned endpoints before rejecting`, async t => {
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const originalCloses = new Map([borrowed, first, second].map(server => [server, server.close.bind(server)]));
    const borrowedEndpoint = await borrowed.start();
    const primary = new PilotDeckError({ code: 'validation_error', message: `original ${point} refusal` });
    const events = [];
    let borrowedCloses = 0;
    let transportCloses = 0;
    let submissions = 0;
    let hookUrl;
    const ownedUrls = [];
    borrowed.close = async () => { borrowedCloses++; await originalCloses.get(borrowed)(); };
    for (const server of [first, second]) {
      const start = server.start.bind(server);
      server.start = async () => { const endpoint = await start(); ownedUrls.push(endpoint.url); return endpoint; };
      server.close = async () => {
        events.push(`${server.name}:begin`);
        await new Promise(resolve => setImmediate(resolve));
        await originalCloses.get(server)();
        events.push(`${server.name}:end`);
        if (server === second) throw new Error('second cleanup refusal after release');
      };
    }
    const hookStart = HostedHookServer.prototype.start;
    const hookClose = HostedHookServer.prototype.close;
    t.mock.method(HostedHookServer.prototype, 'start', async function (...args) {
      const endpoint = await hookStart.apply(this, args); hookUrl = endpoint.url; return endpoint;
    });
    t.mock.method(HostedHookServer.prototype, 'close', async function () {
      await hookClose.call(this); events.push('hooks:end');
    });
    async function* prompt() { throw primary; }
    const query = createQueryWithTransport(point === 'prompt' ? prompt() : 'hello', {
      gatewayUrl: 'ws://127.0.0.1', mcpServers: { borrowed, first, second },
      ...(point === 'thinking' ? { thinking: { type: 'enabled', budgetTokens: 1024 } } : {}),
      ...(point === 'submit' ? { hooks: { PreToolUse: [{ hooks: [() => ({})] }] } } : {}),
    }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_session_thinking') throw primary;
        return method === 'set_mcp_servers' ? { added: ['first', 'second'], errors: [] } : { sessionKey: 'session' };
      },
      stream() { submissions++; throw primary; },
      close() { transportCloses++; events.push('transport:end'); },
    });
    try {
      await assert.rejects(query.next(), error => error === primary);
      const result = await query.result();
      assert.equal(result.status, 'failed');
      assert.equal(result.error, primary);
      assert.equal(borrowedCloses, 0);
      assert.equal(transportCloses, 1);
      assert.equal(submissions, point === 'submit' ? 1 : 0);
      assert.equal(first.config, undefined);
      assert.equal(second.config, undefined);
      assert.deepEqual(events, [...(point === 'submit' ? ['hooks:end'] : []),
        'second:begin', 'second:end', 'first:begin', 'first:end', 'transport:end']);
      for (const url of [...ownedUrls, ...(hookUrl ? [hookUrl] : [])]) await assert.rejects(fetch(url));
      const response = await fetch(borrowedEndpoint.url); assert.equal(response.status, 406); await response.text();
      console.log('W6_SDK_INITIALIZATION_ROLLBACK ' + JSON.stringify({ point, events, transportCloses,
        submissions, borrowedCloses, primaryPreserved: true, ownedEndpointsRefused: ownedUrls.length }));
    } finally {
      // Preserve assertion failures even when the deliberately hostile close rejects.
      await Promise.allSettled([query[Symbol.asyncDispose]()]);
      await Promise.allSettled([...originalCloses.values()].map(close => close()));
    }
  });
}
