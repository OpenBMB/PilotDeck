import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/dist/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/dist/mcp-server.js';

for (const lateStart of [false, true]) {
  test(`query timeout closes its acquired MCP endpoint exactly once, lateStart=${lateStart}`, { timeout: 5000 }, async () => {
    const server = new PilotDeckMcpServerImpl({ name: 'W6-owned', tools: [] });
    const originalStart = server.start.bind(server);
    const originalClose = server.close.bind(server);
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    let entered;
    const admitted = new Promise(resolve => { entered = resolve; });
    let endpoint;
    let closeCalls = 0;
    let submissions = 0;
    server.start = async () => {
      if (lateStart) { entered(); await gate; }
      endpoint = await originalStart();
      return endpoint;
    };
    server.close = async () => { closeCalls++; await originalClose(); };
    const query = createQueryWithTransport('local fixture', {
      gatewayUrl: 'ws://127.0.0.1', authToken: 'W6-local', loadTimeoutMs: 100,
      mcpServers: { owned: server },
    }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_mcp_servers') { entered(); await gate; }
        return { sessionKey: 'W6-owned' };
      },
      stream() { submissions++; return { async *[Symbol.asyncIterator]() {} }; }, close() {},
    });
    try {
      const next = query.next().then(() => undefined, error => error);
      await admitted;
      assert.equal((await next).code, 'timeout');
      release();
      for (let attempt = 0; attempt < 100 && closeCalls === 0; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 5));
      }
      assert.equal(closeCalls, 1);
      assert.equal(submissions, 0);
      await assert.rejects(fetch(endpoint.url));
      query.close();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(closeCalls, 1);
    } finally { release(); query.close(); await originalClose(); }
  });
}
