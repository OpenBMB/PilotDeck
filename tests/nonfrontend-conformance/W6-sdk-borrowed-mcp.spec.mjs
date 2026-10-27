import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/dist/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/dist/mcp-server.js';

test('W6 initialization timeout preserves a caller-owned running MCP endpoint', { timeout: 5000 }, async () => {
  const server = new PilotDeckMcpServerImpl({ name: 'W6-borrowed', tools: [] });
  const endpoint = await server.start();
  const originalClose = server.close.bind(server);
  let closeCalls = 0;
  let closing;
  server.close = () => {
    closeCalls += 1;
    return closing = originalClose();
  };
  let enter;
  const entered = new Promise(resolve => { enter = resolve; });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let transportCloses = 0;
  let submissions = 0;
  const query = createQueryWithTransport('local fixture', {
    gatewayUrl: 'ws://127.0.0.1', authToken: 'W6-local',
    loadTimeoutMs: 100, mcpServers: { borrowed: server },
  }, {
    async connect() { return { mode: 'remote', capabilities: [] }; },
    async request(method) {
      if (method === 'set_mcp_servers') { enter(); await gate; }
      return { sessionKey: 'W6-borrowed' };
    },
    stream() { submissions += 1; return { async *[Symbol.asyncIterator]() {} }; },
    close() { transportCloses += 1; },
  });
  try {
    const response = await fetch(endpoint.url);
    assert.equal(response.status, 406);
    await response.text();
    const next = query.next().then(() => undefined, error => error);
    await entered;
    const error = await next;
    assert.equal(error.code, 'timeout');
    await closing;
    assert.ok(transportCloses > 0);
    assert.equal(submissions, 0);
    assert.equal(closeCalls, 0, 'timeout cleanup must not close a pre-existing caller-owned endpoint');
    const after = await fetch(endpoint.url);
    assert.equal(after.status, 406);
    await after.text();
  } finally {
    release();
    await new Promise(resolve => setImmediate(resolve));
    query.close();
    await originalClose();
  }
});
