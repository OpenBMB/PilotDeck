import assert from 'node:assert/strict';
import test from 'node:test';
import { createPilotDeckClientWithTransportFactory } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const phase of ['identity-snapshot', 'strict-snapshot', 'closed-admission']) {
  test(`SDK resource MCP ${phase} retains admitted target and acquisition boundary`, async () => {
    let release, enter;
    const held = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { enter = resolve; });
    const owned = new PilotDeckMcpServerImpl({ name: 'owned', tools: [] });
    const nativeStart = owned.start.bind(owned), nativeClose = owned.close.bind(owned);
    let starts = 0, closes = 0, transportCloses = 0;
    owned.start = async () => { starts++; enter(); if (phase !== 'closed-admission') await held; return nativeStart(); };
    owned.close = async () => { closes++; return nativeClose(); };
    const requests = [];
    const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: 'ws://127.0.0.1' }, () => ({
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async *stream() {},
      async request(method, params) {
        assert.equal(method, 'set_mcp_servers'); requests.push(structuredClone(params));
        return { added: [], removed: [], errors: phase === 'strict-snapshot' ? [{ name: 'owned', error: 'original rejection' }] : [] };
      },
      close() { transportCloses++; },
    }));
    const input = { sessionId: 'original-session', projectKey: 'original-project', strict: true,
      servers: { owned, descriptor: { type: 'stdio', command: 'original-command', args: ['original-arg'], env: { MARKER: 'original-env' } } } };
    let configuring;
    try {
      if (phase === 'closed-admission') {
        await client.close();
        const result = await client.mcp.setServers(input).catch(error => error);
        assert.equal(result.code, 'transport_error');
        assert.equal(starts, 0, 'closed client must reject before acquiring an endpoint');
        assert.equal(requests.length, 0); assert.equal(closes, 0);
      } else {
        configuring = client.mcp.setServers(input).then(value => ({ value }), error => ({ error }));
        await entered;
        input.sessionId = 'late-session'; input.projectKey = 'late-project'; input.strict = false;
        input.servers.descriptor.command = 'late-command'; input.servers.descriptor.args[0] = 'late-arg';
        input.servers.descriptor.env.MARKER = 'late-env';
        release();
        const result = await configuring;
        assert.equal(requests.length, 1);
        if (phase === 'strict-snapshot') {
          assert.equal(result.error?.code, 'validation_error');
          assert.equal(closes, 1); assert.equal(owned.config, undefined);
        }
        assert.equal(requests[0].sessionKey, 'original-session');
        assert.equal(requests[0].projectKey, 'original-project');
        assert.deepEqual(requests[0].servers.descriptor,
          { type: 'stdio', command: 'original-command', args: ['original-arg'], env: { MARKER: 'original-env' } });
        if (phase !== 'strict-snapshot') {
          assert.equal(result.error, undefined); assert.ok(owned.config);
          const response = await fetch(owned.config.url); assert.equal(response.status, 406); await response.text();
        }
        assert.equal(input.sessionId, 'late-session'); assert.equal(input.strict, false);
      }
      await client.close(); assert.equal(transportCloses, 1);
      console.log('W6_SDK_RESOURCE_MCP_ADMISSION ' + JSON.stringify({ phase, starts, closes,
        requests: requests.length, transportCloses, targetAndDescriptorsRetained: true, admissionBoundaryRetained: true }));
    } finally { release(); await configuring; await client.close(); await nativeClose(); }
  });
}
