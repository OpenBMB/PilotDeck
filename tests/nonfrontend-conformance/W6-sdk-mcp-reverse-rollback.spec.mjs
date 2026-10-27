import assert from 'node:assert/strict';
import test from 'node:test';
import { createPilotDeckClientWithTransportFactory, createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const path of ['prepare', 'query', 'client']) {
  test(`SDK ${path} failure rolls back owned MCP endpoints sequentially in reverse order`, async () => {
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const failing = new PilotDeckMcpServerImpl({ name: 'failing', tools: [] });
    const servers = { borrowed, first, second, ...(path === 'prepare' ? { failing } : {}) };
    const primary = new Error(`original ${path} refusal`);
    const cleanup = new Error('second endpoint cleanup refusal');
    const events = [];
    let configurations = 0;
    let borrowedCloses = 0;
    const originalCloses = new Map([borrowed, first, second, failing].map(server => [server, server.close.bind(server)]));
    const endpoint = await borrowed.start();
    borrowed.close = async () => { borrowedCloses++; await originalCloses.get(borrowed)(); };
    for (const server of [first, second]) {
      server.close = async () => {
        events.push(`${server.name}:begin`);
        await new Promise(resolve => setImmediate(resolve));
        await originalCloses.get(server)();
        events.push(`${server.name}:end`);
        if (server === second) throw cleanup;
      };
    }
    failing.start = async () => { throw primary; };
    const transport = {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_mcp_servers') { configurations++; throw primary; }
        return { sessionKey: 'session' };
      },
      stream() { return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() {},
    };
    const options = { gatewayUrl: 'ws://127.0.0.1', strictMcpConfig: true };
    const query = path === 'client' ? undefined : createQueryWithTransport('hello', options, transport);
    const client = path === 'client' ? createPilotDeckClientWithTransportFactory(options, () => transport) : undefined;
    try {
      if (query) await query.next();
      const configure = query ? query.setMcpServers(servers)
        : client.mcp.setServers({ sessionId: 'session', servers, strict: true });
      await assert.rejects(configure, error => error === primary);
      assert.equal(configurations, path === 'prepare' ? 0 : 1);
      assert.equal(borrowedCloses, 0);
      assert.equal(first.config, undefined);
      assert.equal(second.config, undefined);
      const response = await fetch(endpoint.url);
      assert.equal(response.status, 406);
      await response.text();
      assert.deepEqual(events, ['second:begin', 'second:end', 'first:begin', 'first:end']);
      console.log('W6_SDK_MCP_REVERSE_ROLLBACK ' + JSON.stringify({ path, events, configurations,
        primaryPreserved: true, cleanupContinued: true, borrowedCloses }));
    } finally {
      await query?.[Symbol.asyncDispose]();
      await client?.close();
      await Promise.allSettled([...originalCloses.values()].map(close => close()));
    }
  });
}
