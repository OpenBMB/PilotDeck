import assert from 'node:assert/strict';
import test from 'node:test';
import { QQChannel } from '../../src/adapters/channel/qq/QQChannel.js';
import { QQBotGateway } from '../../src/adapters/channel/qq/qqbot-gateway.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const deps = { gateway: {} as never, logger: { info() {}, warn() {}, error() {} } };

for (const kind of ['group', 'direct'] as const) {
  for (const outcome of ['success', 'failure'] as const) {
    test(`W6 QQ stop waits admitted ${kind} HTTP ${outcome} without replay`, async t => {
      const entered = deferred(); const release = deferred();
      let posts = 0; let bodies = 0; let closed = 0;
      t.mock.method(QQBotGateway.prototype, 'connect', async function (this: QQBotGateway) {
        Object.assign(this, { tokenInfo: { accessToken: 'original-token', expiresAt: Date.now() + 3_600_000 } });
      });
      const originalClose = QQBotGateway.prototype.close;
      t.mock.method(QQBotGateway.prototype, 'close', function (this: QQBotGateway) { closed++; originalClose.call(this); });
      t.mock.method(globalThis, 'fetch', async (_url: string | URL | Request, options?: RequestInit) => {
        posts++; assert.equal(options?.method, 'POST');
        assert.equal((options?.headers as Record<string, string>).Authorization, 'QQBot original-token');
        assert.deepEqual(JSON.parse(String(options?.body)), { content: 'original content', msg_type: 0,
          msg_id: 'original-message', msg_seq: 3 });
        if (outcome === 'success') { entered.resolve(); await release.promise; }
        return { ok: outcome === 'success', status: 503, async arrayBuffer() { return new ArrayBuffer(0); }, async text() {
          bodies++; entered.resolve(); await release.promise; return 'original HTTP refusal';
        } } as Response;
      });
      const channel = new QQChannel({ appId: 'fixture', clientSecret: 'fixture' });
      const handle = await channel.start(deps);
      const send = channel as unknown as {
        sendReply(id: string, content: string, message: string, sequence: number): Promise<boolean>;
        sendC2CReply(id: string, content: string, message: string, sequence: number): Promise<boolean>;
      };
      const sending = (kind === 'group' ? send.sendReply.bind(send) : send.sendC2CReply.bind(send))(
        'original-target', 'original content', 'original-message', 3);
      let stopped = false;
      try {
        await entered.promise;
        const originalStopping = handle.stop();
        assert.equal(handle.stop(), originalStopping);
        const stopping = originalStopping.then(() => { stopped = true; });
        await tick();
        assert.equal(closed, 1);
        assert.equal(stopped, false, 'stop must retain the original admitted HTTP request/body');
        release.resolve();
        assert.equal(await sending, outcome === 'success'); await stopping;
        assert.equal(stopped, true); assert.equal(posts, 1); assert.equal(bodies, outcome === 'failure' ? 1 : 0);
        await handle.stop(); assert.equal(closed, 1);
      } finally { release.resolve(); await sending; await handle.stop(); }
    });
  }
}

test('W6 QQ retired stop handle retains original generation and cannot close replacement', async t => {
  const bots: QQBotGateway[] = []; const closed: QQBotGateway[] = [];
  t.mock.method(QQBotGateway.prototype, 'connect', async function (this: QQBotGateway) { bots.push(this); });
  const originalClose = QQBotGateway.prototype.close;
  t.mock.method(QQBotGateway.prototype, 'close', function (this: QQBotGateway) { closed.push(this); originalClose.call(this); });
  const channel = new QQChannel({ appId: 'fixture', clientSecret: 'fixture' });
  const first = await channel.start(deps); await first.stop();
  const second = await channel.start(deps);
  try { await first.stop(); assert.deepEqual(closed, [bots[0]]); }
  finally { await second.stop(); }
  assert.deepEqual(closed, bots);
});

test('W6 QQ close refusal still drains original send and retains shared exact failure', async t => {
  const entered = deferred(); const release = deferred(); const refusal = new Error('original close refusal');
  let sends = 0; let closes = 0;
  t.mock.method(QQBotGateway.prototype, 'connect', async () => {});
  t.mock.method(QQBotGateway.prototype, 'close', () => { closes++; throw refusal; });
  t.mock.method(QQBotGateway.prototype, 'sendGroupMessage', async () => { sends++; entered.resolve(); await release.promise; });
  const channel = new QQChannel({ appId: 'fixture', clientSecret: 'fixture' });
  const handle = await channel.start(deps);
  const send = channel as unknown as { sendReply(id: string, text: string): Promise<boolean> };
  const sending = send.sendReply('original', 'original'); await entered.promise;
  let stopped = false;
  const stopping = handle.stop(); const observed = stopping.catch(error => { stopped = true; return error; });
  try {
    await tick(); assert.equal(stopped, false);
    assert.equal(await send.sendReply('late', 'late'), false); assert.equal(sends, 1);
    assert.equal(handle.stop(), stopping);
    release.resolve(); assert.equal(await sending, true); assert.equal(await observed, refusal);
    assert.equal(await handle.stop().catch(error => error), refusal); assert.equal(closes, 1);
  } finally { release.resolve(); await sending; await observed; }
});
