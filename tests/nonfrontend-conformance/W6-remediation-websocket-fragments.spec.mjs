import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import WebSocket from 'ws';
import { startGatewayServer } from '../../dist/src/gateway/server/GatewayServer.js';
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from '../../dist/src/gateway/protocol/version.js';

test('W6 Gateway accepts a valid fragmented hello from the ws client', { timeout: 5000 }, async t => {
  const server = await startGatewayServer({
    gateway: { describeServer: async () => ({ mode: 'in_process', capabilities: [] }) },
    host: '127.0.0.1', port: 0, token: 'W6-fragment-local',
  });
  const client = new WebSocket(server.wsUrl);
  t.after(async () => { client.terminate(); await server.close(); });
  const outcome = new Promise(resolve => {
    client.once('message', bytes => resolve({ kind: 'message', value: JSON.parse(bytes.toString()) }));
    client.once('close', (code, reason) => resolve({ kind: 'close', code, reason: reason.toString() }));
    client.once('error', error => resolve({ kind: 'error', message: error.message }));
  });
  await once(client, 'open');
  const hello = JSON.stringify({ type: 'hello', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
    token: server.token, clientName: 'sdk', clientVersion: 'test' });
  const split = Math.floor(hello.length / 2);
  client.send(hello.slice(0, split), { fin: false });
  client.send(hello.slice(split), { fin: true });
  const observed = await outcome;
  assert.equal(observed.kind, 'message', `valid fragmented hello rejected: ${JSON.stringify(observed)}`);
  assert.equal(observed.value.type, 'hello_ok');
});

