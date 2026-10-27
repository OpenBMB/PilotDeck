import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { WeComChannel } from '../../src/adapters/channel/wecom/WeComChannel.js';

test('late close of replaced WeCom socket preserves the current socket request', async () => {
  const sockets: Socket[] = [];
  class Socket extends EventEmitter {
    readyState = 1;
    constructor() {
      super();
      sockets.push(this);
      queueMicrotask(() => this.emit('open'));
    }
    send(raw: string) {
      const request = JSON.parse(raw);
      if (request.cmd === 'aibot_subscribe') {
        queueMicrotask(() => this.emit('message', Buffer.from(JSON.stringify({
          headers: request.headers, body: { errcode: 0 },
        }))));
      }
    }
    close() { this.readyState = 3; }
  }
  let sequence = 0;
  const channel: any = new WeComChannel({ botKey: 'local', extra: { secret: 'local' },
    webSocketCtor: Socket, uuid: () => `w6-${++sequence}`, reconnectBackoffMs: [60000] });
  const handle = await channel.start({ gateway: {}, logger: { info() {}, warn() {}, error() {} } });
  let outcome;
  try {
    assert.equal(sockets.length, 1);
    await channel.connectWs();
    assert.equal(sockets.length, 2);
    assert.equal(channel.ws, sockets[1]);
    const waiting: Promise<unknown> = channel.waitForReq('current-operation', 60000);
    outcome = waiting.then(value => ({ value }), (error: Error) => ({ error: error.message }));
    sockets[0]!.emit('close');
    assert.equal(channel.pending.has('current-operation'), true,
      'an obsolete socket close must not reject a request owned by the replacement socket');
  } finally {
    await handle.stop();
    await outcome;
    for (const socket of sockets) socket.removeAllListeners();
  }
});
