import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { QQChannel } from '../../src/adapters/channel/qq/QQChannel.js';
import { QQBotGateway } from '../../src/adapters/channel/qq/qqbot-gateway.js';

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const deps = { gateway: {} as never, logger: { info() {}, warn() {}, error() {} } };

for (const kind of ['group', 'direct'] as const) {
  for (const outcome of ['complete', 'disconnect'] as const) {
    test(`W6 QQ native ${kind} success headers retain body until ${outcome}`, async t => {
      const headers = gate(), release = gate(), peerClosed = gate();
      let posts = 0, closes = 0;
      const server = createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(Buffer.from(chunk));
        posts++;
        assert.equal(req.method, 'POST');
        assert.equal(req.url, kind === 'group' ? '/v2/groups/original-target/messages' : '/v2/users/original-target/messages');
        assert.equal(req.headers.authorization, 'QQBot original-token');
        assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()), {
          content: 'original content', msg_type: 0, msg_id: 'original-message', msg_seq: 3,
        });
        res.once('close', peerClosed.resolve);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write('{"id":');
        await release.promise;
        if (outcome === 'complete') res.end('"original-platform-message"}');
        else res.destroy();
      });
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
      const address = server.address(); assert.ok(address && typeof address !== 'string');
      const nativeFetch = globalThis.fetch;
      t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
        const original = new URL(String(input));
        assert.equal(original.origin, 'https://api.sgroup.qq.com');
        const response = await nativeFetch(`http://127.0.0.1:${address.port}${original.pathname}`, init);
        assert.equal(response.ok, true); assert.equal(response.bodyUsed, false);
        headers.resolve(); return response;
      });
      t.mock.method(QQBotGateway.prototype, 'connect', async function (this: QQBotGateway) {
        Object.assign(this, { tokenInfo: { accessToken: 'original-token', expiresAt: Date.now() + 3_600_000 } });
      });
      const originalClose = QQBotGateway.prototype.close;
      t.mock.method(QQBotGateway.prototype, 'close', function (this: QQBotGateway) { closes++; originalClose.call(this); });
      const channel = new QQChannel({ appId: 'fixture', clientSecret: 'fixture' });
      const handle = await channel.start(deps);
      const send = channel as unknown as {
        sendReply(id: string, text: string, message: string, sequence: number): Promise<boolean>;
        sendC2CReply(id: string, text: string, message: string, sequence: number): Promise<boolean>;
      };
      let sent = false, stopped = false;
      const sending = (kind === 'group' ? send.sendReply.bind(send) : send.sendC2CReply.bind(send))(
        'original-target', 'original content', 'original-message', 3).then(result => { sent = true; return result; });
      let stopping: Promise<void> | undefined;
      try {
        await headers.promise;
        const originalStopping = handle.stop(); assert.equal(handle.stop(), originalStopping);
        stopping = originalStopping.then(() => { stopped = true; });
        await tick(); await tick();
        assert.equal(stopped, false, 'Native success headers do not release the admitted response body');
        assert.equal(sent, false, 'Message method must retain its original body operation');
        assert.equal(closes, 1); assert.equal(posts, 1);
        assert.equal(await send.sendReply('late', 'late', 'late', 1), false);
        release.resolve();
        assert.equal(await sending, outcome === 'complete');
        await stopping; await peerClosed.promise;
        assert.equal(stopped, true); assert.equal(posts, 1); assert.equal(closes, 1);
      } finally {
        release.resolve(); await sending; await (stopping ?? handle.stop());
        server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
      }
    });
  }
}
