import assert from 'node:assert/strict';
import test from 'node:test';
import { QQChannel } from '../../src/adapters/channel/qq/QQChannel.js';
import { QQBotGateway } from '../../src/adapters/channel/qq/qqbot-gateway.js';
import type { Gateway } from '../../src/gateway/protocol/types.js';

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const kind of ['group', 'direct'] as const) {
  for (const interaction of ['elicitation', 'permission'] as const) {
  test(`W6 QQ retired ${kind} ${interaction} answer drains its original Gateway without replacement confirmation`, async t => {
    const prompted = gate(), answered = gate(), releaseAnswer = gate(), releaseRun = gate(), newSent = gate();
    const bots: QQBotGateway[] = [], sent: Array<{ bot: QQBotGateway; text: string }> = [];
    let originalAnswers = 0, replacementAnswers = 0, replacementRuns = 0;
    t.mock.method(QQBotGateway.prototype, 'connect', async function (this: QQBotGateway) { bots.push(this); });
    t.mock.method(QQBotGateway.prototype, 'close', () => {});
    const send = async function (this: QQBotGateway, _id: string, text: string) {
      sent.push({ bot: this, text }); if (text === 'new') newSent.resolve(); else prompted.resolve();
    };
    t.mock.method(QQBotGateway.prototype, 'sendGroupMessage', send);
    t.mock.method(QQBotGateway.prototype, 'sendC2CMessage', send);
    const original = {
      async *submitTurn() {
        yield interaction === 'elicitation'
          ? { type: 'elicitation_request', requestId: 'original-request', questions: [] }
          : { type: 'permission_request', requestId: 'original-request', toolName: 'original-tool', payload: {} };
        await releaseRun.promise;
      },
      async respondElicitation(input: { requestId: string }) {
        assert.equal(input.requestId, 'original-request'); originalAnswers++; answered.resolve();
        await releaseAnswer.promise; releaseRun.resolve();
      },
      async permissionDecide(input: { requestId: string }) {
        assert.equal(input.requestId, 'original-request'); originalAnswers++; answered.resolve();
        await releaseAnswer.promise; releaseRun.resolve(); return { delivered: true };
      },
    } as unknown as Gateway;
    const replacement = {
      async *submitTurn() { replacementRuns++; yield { type: 'assistant_text_delta', text: 'new' }; },
      async respondElicitation() { replacementAnswers++; },
      async permissionDecide() { replacementAnswers++; return { delivered: true }; },
    } as unknown as Gateway;
    const channel = new QQChannel({ appId: 'fixture', clientSecret: 'fixture' });
    const emit = (bot: QQBotGateway, content: string) => kind === 'group'
      ? bot.emit('group_message', { id: content, content, group_openid: 'group', author: { member_openid: 'user' } })
      : bot.emit('c2c_message', { id: content, content, author: { user_openid: 'user' } });
    const first = await channel.start({ gateway: original, logger });
    let second: Awaited<ReturnType<QQChannel['start']>> | undefined;
    emit(bots[0]!, 'run'); await prompted.promise; await tick(); emit(bots[0]!, '0'); await answered.promise;
    let stopped = false; const stopping = first.stop().then(() => { stopped = true; });
    try {
      await tick(); assert.equal(stopped, false);
      second = await channel.start({ gateway: replacement, logger });
      emit(bots[1]!, 'run'); await newSent.promise;
      assert.equal(replacementRuns, 1); assert.equal(replacementAnswers, 0);
      releaseAnswer.resolve(); await stopping;
      assert.equal(originalAnswers, 1); assert.equal(replacementAnswers, 0);
      assert.equal(sent.filter(value => value.bot === bots[1]).length, 1);
      assert.equal(sent.length, 2);
    } finally { releaseAnswer.resolve(); releaseRun.resolve(); await stopping; await second?.stop(); }
  });
  }
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const logger = { info() {}, warn() {}, error() {} };

for (const kind of ['group', 'direct'] as const) {
  for (const phase of ['stream', 'chunk'] as const) {
    test(`W6 QQ retired ${kind} ${phase} drains original handler without publishing to replacement`, async t => {
      const entered = gate(), release = gate(), replacementSent = gate();
      const bots: QQBotGateway[] = [], closed: QQBotGateway[] = [];
      const sent: Array<{ bot: QQBotGateway; text: string }> = [];
      let originalRuns = 0, replacementRuns = 0;
      t.mock.method(QQBotGateway.prototype, 'connect', async function (this: QQBotGateway) { bots.push(this); });
      t.mock.method(QQBotGateway.prototype, 'close', function (this: QQBotGateway) { closed.push(this); });
      const sending = async function (this: QQBotGateway, _target: string, text: string) {
        sent.push({ bot: this, text }); if (text === 'new') replacementSent.resolve();
      };
      t.mock.method(QQBotGateway.prototype, 'sendGroupMessage', sending);
      t.mock.method(QQBotGateway.prototype, 'sendC2CMessage', sending);
      const original = { async *submitTurn() {
        originalRuns++;
        if (phase === 'stream') { entered.resolve(); await release.promise; }
        yield { type: 'assistant_text_delta', text: phase === 'chunk' ? 'old1old2' : 'old' };
      } } as unknown as Gateway;
      const replacement = { async *submitTurn() {
        replacementRuns++; yield { type: 'assistant_text_delta', text: 'new' };
      } } as unknown as Gateway;
      const channel = new QQChannel({ appId: 'fixture', clientSecret: 'fixture', maxMessageLength: 4 });
      if (phase === 'chunk') t.mock.method(channel as unknown as { sleep(ms: number): Promise<void> }, 'sleep', async () => {
        entered.resolve(); await release.promise;
      });
      const emit = (bot: QQBotGateway, id: string) => kind === 'group'
        ? bot.emit('group_message', { id, group_openid: 'group', author: { member_openid: 'user' }, content: 'run' })
        : bot.emit('c2c_message', { id, author: { user_openid: 'user' }, content: 'run' });
      const first = await channel.start({ gateway: original, logger });
      let second: Awaited<ReturnType<QQChannel['start']>> | undefined;
      let stopped = false;
      emit(bots[0]!, 'old-message'); await entered.promise;
      const stopping = first.stop(); assert.equal(first.stop(), stopping);
      const observed = stopping.then(() => { stopped = true; });
      try {
        await tick();
        assert.equal(stopped, false, 'Stop must retain the original admitted inbound task');
        second = await channel.start({ gateway: replacement, logger });
        release.resolve(); await observed;
        emit(bots[0]!, 'stale-message'); await tick();
        assert.equal(originalRuns, 1); assert.equal(replacementRuns, 0);
        assert.deepEqual(sent.map(value => value.text), phase === 'chunk' ? ['old1'] : []);
        assert.ok(sent.every(value => value.bot === bots[0]));
        emit(bots[1]!, 'new-message'); await replacementSent.promise;
        assert.equal(replacementRuns, 1); assert.equal(sent.at(-1)?.bot, bots[1]);
        await second.stop(); assert.deepEqual(closed, bots);
      } finally { release.resolve(); await observed; await second?.stop(); }
    });
  }
}
