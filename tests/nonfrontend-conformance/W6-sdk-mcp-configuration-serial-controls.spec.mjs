import './W6-sdk-dynamic-mcp-close.spec.mjs';
import './W6-sdk-normal-mcp-disposal.spec.mjs';
import './W6-sdk-mcp-reverse-rollback.spec.mjs';
import './W6-sdk-initialization-close-reentry.spec.mjs';
import './W6-sdk-mcp-drain-integration.spec.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const phase of ['cold-initialization', 'queued-close']) {
  test(`SDK MCP serial queue preserves ${phase} admission and drain`, async () => {
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const nativeCloses = [first, second].map(server => server.close.bind(server));
    let release, enter;
    const held = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { enter = resolve; });
    let configurations = 0, secondStarts = 0, closes = 0;
    const startSecond = second.start.bind(second);
    second.start = async () => { secondStarts++; return startSecond(); };
    const query = createQueryWithTransport('hello', { gatewayUrl: 'ws://127.0.0.1',
      ...(phase === 'cold-initialization' ? { mcpServers: { first } } : {}) }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_mcp_servers') {
          configurations++;
          if (phase === 'queued-close' && configurations === 1) { enter(); await held; }
          return { added: [], removed: [], errors: [] };
        }
        return { sessionKey: 'session' };
      },
      stream() { return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() { closes++; },
    });
    try {
      if (phase === 'cold-initialization') {
        await query.setMcpServers({ second });
        assert.equal(configurations, 2);
        assert.equal(secondStarts, 1);
        assert.ok(first.config && second.config);
        await query.next();
      } else {
        await query.next();
        const configuring = query.setMcpServers({ first }).catch(error => error);
        await entered;
        const queued = query.setMcpServers({ second }).catch(error => error);
        const disposing = query[Symbol.asyncDispose]();
        let disposed = false; void disposing.then(() => { disposed = true; });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(disposed, false);
        assert.equal(secondStarts, 0);
        release();
        assert.equal((await configuring).code, 'transport_error');
        assert.equal((await queued).code, 'transport_error');
        await disposing;
        assert.equal(configurations, 1);
        assert.equal(secondStarts, 0);
      }
      const endpoint = first.config;
      await query[Symbol.asyncDispose]();
      assert.equal(closes, 1);
      assert.equal(first.config, undefined);
      assert.equal(second.config, undefined);
      if (endpoint) await assert.rejects(fetch(endpoint.url));
    } finally {
      release(); await query[Symbol.asyncDispose]();
      await Promise.allSettled(nativeCloses.map(close => close()));
    }
  });
}
