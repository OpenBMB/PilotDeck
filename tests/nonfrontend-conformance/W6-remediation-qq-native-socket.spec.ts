import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { Socket } from 'node:net';
import test from 'node:test';
import WebSocket, { WebSocketServer } from 'ws';
import { QQChannel } from '../../src/adapters/channel/qq/QQChannel.js';
import { QQBotGateway } from '../../src/adapters/channel/qq/qqbot-gateway.js';

const tick = () => new Promise<void>(resolve => setImmediate(resolve));
function gate() {
  let resolve!: () => void;
  return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() };
}

for (const phase of ['open', 'connecting', 'replaced'] as const) {
  test(`W6 QQ native ${phase} stop retains original socket close confirmation`, { timeout: 10000 }, async t => {
    const server = createServer();
    const wss = new WebSocketServer({ noServer: true });
    const upgraded = gate(), accepted = gate(), socketClosed = gate();
    let peer: WebSocket | undefined, pendingPeer: Socket | undefined, bot: QQBotGateway | undefined;
    let client: WebSocket | undefined, stopped = false, socketDidClose = false, upgrades = 0;
    const peers: WebSocket[] = [];
    server.on('upgrade', (request, socket, head) => {
      upgrades++; pendingPeer = socket as Socket;
      socket.on('end', () => socket.end());
      accepted.resolve();
      if (phase !== 'connecting') wss.handleUpgrade(request, socket, head, ws => {
        peer = ws; peers.push(ws); ws.pause(); upgraded.resolve();
      });
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
      const url = String(input);
      assert.ok(url === 'https://bots.qq.com/app/getAppAccessToken' || url === 'https://api.sgroup.qq.com/gateway');
      return new Response(JSON.stringify(url.includes('getAppAccessToken')
        ? { access_token: 'local-token', expires_in: '3600' }
        : { url: `ws://127.0.0.1:${address.port}` }), { status: 200 });
    });
    const originalConnect = QQBotGateway.prototype.connect;
    t.mock.method(QQBotGateway.prototype, 'connect', async function (this: QQBotGateway) {
      bot = this; await originalConnect.call(this);
      client = (this as unknown as { ws: WebSocket }).ws;
      client.once('close', () => { socketDidClose = true; socketClosed.resolve(); });
    });
    const channel = new QQChannel({ appId: 'fixture', clientSecret: 'fixture' });
    const handle = await channel.start({ gateway: {} as never, logger: { info() {}, warn() {}, error() {} } });
    let stopping: Promise<void> | undefined;
    try {
      assert.ok(bot); assert.ok(client);
      await accepted.promise;
      if (phase !== 'connecting') {
        await upgraded.promise;
        if (client.readyState !== WebSocket.OPEN) await once(client, 'open');
      }
      const originalClient = client, originalPeer = peer;
      if (phase === 'replaced') {
        await bot.connect();
        await once(client!, 'open');
        assert.notEqual(client, originalClient);
        assert.equal(originalClient.readyState, WebSocket.CLOSING);
      }
      const originalStop = handle.stop(); assert.equal(handle.stop(), originalStop);
      stopping = originalStop.then(() => { stopped = true; });
      if (phase !== 'connecting') {
        await tick(); await tick();
        assert.equal(client.readyState, WebSocket.CLOSING);
        assert.equal(socketDidClose, false);
        assert.equal(stopped, false, 'Stop must retain native close handshake');
        peer!.resume();
        if (phase === 'replaced') {
          await once(client, 'close');
          await tick();
          assert.equal(stopped, false, 'Current socket close cannot release a still-retiring original socket');
          assert.equal(originalClient.readyState, WebSocket.CLOSING);
          originalPeer!.resume();
        }
      }
      await stopping;
      assert.equal(socketDidClose, true, 'Stop must follow original native close confirmation');
      await socketClosed.promise;
      assert.equal(upgrades, phase === 'replaced' ? 2 : 1); assert.equal(client.readyState, WebSocket.CLOSED);
      assert.equal(originalClient.readyState, WebSocket.CLOSED);
      assert.equal(stopped, true);
    } finally {
      for (const socket of peers) { socket.resume(); socket.terminate(); }
      client?.terminate(); pendingPeer?.destroy();
      await (stopping ?? handle.stop());
      await new Promise<void>(resolve => wss.close(() => resolve()));
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
}
