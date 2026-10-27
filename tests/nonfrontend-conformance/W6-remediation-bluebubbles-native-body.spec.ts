import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { BlueBubblesChannel } from '../../src/adapters/channel/bluebubbles/BlueBubblesChannel.js';

function gate() {
  let resolve!: () => void;
  return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

for (const outcome of ['complete', 'disconnect', 'stop'] as const) {
  test(`W6 BlueBubbles native successful send retains body until ${outcome}`, { timeout: 10000 }, async t => {
    const headers = gate(), release = gate(), peerClosed = gate(), returned = gate();
    let posts = 0, turns = 0, sent = false, result: boolean | undefined;
    const server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      posts++;
      assert.equal(req.url, '/api/v1/message/text'); assert.equal(req.method, 'POST');
      assert.equal(req.headers.authorization, 'Bearer local-only');
      const body = JSON.parse(Buffer.concat(chunks).toString());
      assert.equal(body.chatGuid, 'original-chat'); assert.equal(body.message, 'original answer');
      assert.equal(body.password, 'local-only'); assert.equal(typeof body.tempGuid, 'string');
      res.once('close', peerClosed.resolve);
      res.writeHead(200, { 'content-type': 'application/json' }); res.write('{"status":');
      await release.promise;
      if (outcome === 'disconnect') res.destroy(); else res.end('200}');
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    t.mock.method(globalThis, 'setInterval', () => ({}) as never);
    t.mock.method(globalThis, 'clearInterval', () => {});
    const nativeFetch = globalThis.fetch;
    t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (init?.method !== 'POST') return new Response(JSON.stringify([
        { guid: 'original-message', chatGuid: 'original-chat', text: 'original prompt', dateCreated: Date.now() },
      ]));
      const response = await nativeFetch(input, init);
      assert.equal(response.ok, true); assert.equal(response.bodyUsed, false);
      headers.resolve(); return response;
    });
    const originalSend = BlueBubblesChannel.prototype as unknown as {
      sendReply(id: string, text: string, generation: number): Promise<boolean>;
    };
    const send = originalSend.sendReply;
    t.mock.method(originalSend, 'sendReply', async function (this: BlueBubblesChannel, ...args: [string, string, number]) {
      result = await send.apply(this, args); sent = true; returned.resolve(); return result;
    });
    const channel = new BlueBubblesChannel({ serverUrl: `http://127.0.0.1:${address.port}`, password: 'local-only' });
    const handle = await channel.start({ gateway: { async *submitTurn() {
      turns++; yield { type: 'assistant_text_delta', text: 'original answer' };
    } } as never, logger: { info() {}, warn() {}, error() {} } });
    try {
      await headers.promise; await tick(); await tick();
      assert.equal(sent, false, 'Success headers must not release the original send body');
      if (outcome === 'stop') await handle.stop(); else release.resolve();
      await returned.promise; await peerClosed.promise;
      assert.equal(result, outcome === 'complete');
      assert.equal(posts, 1); assert.equal(turns, 1);
      await handle.stop();
    } finally {
      release.resolve(); await handle.stop();
      server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
}
