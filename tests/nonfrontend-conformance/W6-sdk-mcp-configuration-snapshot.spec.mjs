import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const phase of ['queued', 'starting']) {
  test(`SDK MCP configuration snapshots admitted descriptors during ${phase} while preserving hosted identity`, async () => {
    let release, enter;
    const held = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { enter = resolve; });
    const owned = new PilotDeckMcpServerImpl({ name: 'original-owned', tools: [] });
    const replacement = new PilotDeckMcpServerImpl({ name: 'caller-replacement', tools: [] });
    const nativeStart = owned.start.bind(owned), nativeClose = owned.close.bind(owned);
    let ownedStarts = 0, replacementStarts = 0, ownedCloses = 0;
    const startReplacement = replacement.start.bind(replacement);
    replacement.start = async () => { replacementStarts++; return startReplacement(); };
    owned.start = async () => {
      ownedStarts++;
      if (phase === 'starting') { enter(); await held; }
      return nativeStart();
    };
    owned.close = async () => { ownedCloses++; return nativeClose(); };
    const descriptors = {
      process: { type: 'stdio', command: 'original-command', args: ['original-argument'],
        env: { MARKER: 'original-env' }, cwd: '/original-cwd', timeout: 71,
        deferredTools: [{ name: 'original-tool', description: 'original-description' }] },
      alias: { type: 'http', url: 'http://127.0.0.1/original-alias', headers: { marker: 'original-alias' } },
      http: { type: 'streamable_http', url: 'http://127.0.0.1/original-http', headers: { marker: 'original-http' } },
      sse: { type: 'sse', url: 'http://127.0.0.1/original-sse', headers: { marker: 'original-sse' } },
    };
    const original = structuredClone(descriptors);
    const servers = { owned, ...descriptors };
    const requests = [];
    let transportCloses = 0;
    const query = createQueryWithTransport('hello', { gatewayUrl: 'ws://127.0.0.1' }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method, input) {
        if (method === 'set_mcp_servers') {
          requests.push(structuredClone(input.servers));
          if (phase === 'queued' && requests.length === 1) { enter(); await held; }
          return { added: [], removed: [], errors: [] };
        }
        return { sessionKey: 'session' };
      },
      stream() { return { async *[Symbol.asyncIterator]() { yield { type: 'turn.started', runId: 'run' }; } }; },
      close() { transportCloses++; },
    });
    let prior, configuring;
    try {
      await query.next();
      if (phase === 'queued') {
        prior = query.setMcpServers({ existing: { type: 'stdio', command: 'first-command' } });
        await entered;
      }
      configuring = query.setMcpServers(servers);
      if (phase === 'starting') await entered;
      servers.owned = replacement;
      servers.added = { type: 'stdio', command: 'late-command' };
      descriptors.process.command = 'late-command'; descriptors.process.args[0] = 'late-argument';
      descriptors.process.env.MARKER = 'late-env'; descriptors.process.cwd = '/late-cwd'; descriptors.process.timeout = 99;
      descriptors.process.deferredTools[0].description = 'late-description';
      for (const descriptor of [descriptors.alias, descriptors.http, descriptors.sse]) {
        descriptor.url += '-late'; descriptor.headers.marker = 'late-header';
      }
      const mutatedByCaller = structuredClone(descriptors);
      release();
      await prior; await configuring;
      const sent = requests.at(-1);
      assert.deepEqual(Object.keys(sent), ['owned', 'process', 'alias', 'http', 'sse']);
      assert.deepEqual(sent.process, original.process);
      assert.deepEqual(sent.alias, { ...original.alias, type: 'streamable_http' });
      assert.deepEqual(sent.http, original.http); assert.deepEqual(sent.sse, original.sse);
      assert.equal(ownedStarts, 1); assert.equal(replacementStarts, 0);
      assert.ok(owned.config); assert.equal(sent.owned.url, owned.config.url);
      assert.deepEqual(descriptors, mutatedByCaller, 'SDK must not restore or alter the caller mutations');
      const endpoint = owned.config;
      const response = await fetch(endpoint.url); assert.equal(response.status, 406); await response.text();
      await query[Symbol.asyncDispose]();
      assert.equal(ownedCloses, 1); assert.equal(transportCloses, 1);
      await assert.rejects(fetch(endpoint.url));
      console.log('W6_SDK_MCP_CONFIGURATION_SNAPSHOT ' + JSON.stringify({ phase, requests: requests.length,
        ownedStarts, replacementStarts, ownedCloses, transportCloses, inputSnapshotsRetained: true,
        originalHostedIdentityRetained: true, callerMutationsPreserved: true, nativeListenerReleased: true }));
    } finally {
      release(); await Promise.allSettled([prior, configuring]); await query[Symbol.asyncDispose]();
      await Promise.allSettled([nativeClose(), replacement.close()]);
    }
  });
}
