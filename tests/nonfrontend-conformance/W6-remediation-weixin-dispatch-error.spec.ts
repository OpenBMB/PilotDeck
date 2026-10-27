import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { WeixinChannel } from '../../src/adapters/channel/weixin/WeixinChannel.js';
import { WeixinSessionMapper } from '../../src/adapters/channel/weixin/WeixinSessionMapper.js';

function gate<T>() {
  let resolve!: (value: T) => void;
  return { promise: new Promise<T>(done => { resolve = done; }), resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

async function scenario(phase: string) {
  const poll = gate<unknown>(), recovery = gate<unknown>(), done = gate<unknown>();
  const rejected: unknown[] = [], logs: Array<{ message: string; data?: Record<string, unknown> }> = [];
  const turns: string[] = []; let polls = 0, extracted = 0, mappings = 0;
  const failure = Object.assign(new Error('original dispatch failure'), { code: 'W6_ORIGINAL_DISPATCH' });
  process.on('unhandledRejection', error => rejected.push(error));
  const mapper = new WeixinSessionMapper();
  const resolve = mapper.resolve.bind(mapper);
  mapper.resolve = input => { if (phase === 'mapper' && ++mappings === 1) throw failure; return resolve(input); };
  const channel = new WeixinChannel({ credentialsPath: '/controlled/unopened.json', mapper,
    liveReplyOptions: { turnTimeoutMs: 0 }, clientFactory() {
      return { cursor: 'original-cursor', async poll() { return await (++polls === 1 ? poll.promise : polls === 2 ? recovery.promise : done.promise) as never; },
        async sendTextChunked() { return 1; }, async sendMedia() {}, async getUploadUrl() { return {}; }, async sendTyping() {} };
    } });
  Object.assign(channel, {
    loadCredentials: () => ({ baseUrl: 'https://controlled.invalid', botToken: 'local-only', accountId: 'original' }),
    saveCredentials() {},
    async extractIncomingMessage(msg: { text: string }) {
      if (phase === 'extraction' && ++extracted === 1) throw failure;
      return { text: msg.text, attachments: [] };
    },
  });
  const handle = await channel.start({ gateway: { async *submitTurn(input: { message: string }) { turns.push(input.message); } } as never,
    logger: { info() {}, warn() {}, error(message, data) { logs.push({ message, data }); } } });
  try {
    poll.resolve({ ret: 0, msgs: [{ message_type: 1, from_user_id: 'original-chat', text: 'failed input' }] });
    await tick(); await tick();
    recovery.resolve({ ret: 0, msgs: [{ message_type: 1, from_user_id: 'original-chat', text: 'recovery input' }] });
    await tick(); await tick();
    const stopping = handle.stop(); done.resolve({ ret: 0, msgs: [] }); await stopping;
    assert.deepEqual(rejected, [], 'Original dispatch rejection must be observed by the poll owner');
    const diagnostics = logs.filter(row => row.message === 'adapters/channel/weixin/WeixinChannel.pollDispatch');
    assert.equal(diagnostics.length, 1);
    assert.deepEqual(diagnostics[0]!.data?.error, { name: 'Error', code: 'W6_ORIGINAL_DISPATCH' });
    assert.deepEqual(turns, ['recovery input']);
    assert.equal((channel as unknown as { preparationCalls: Set<unknown> }).preparationCalls.size, 0);
    console.log(JSON.stringify({ phase, unhandled: rejected.length, diagnostics: diagnostics.length, turns, polls }));
  } finally { poll.resolve({ ret: 0 }); recovery.resolve({ ret: 0 }); done.resolve({ ret: 0 }); await handle.stop(); }
}

if (process.env.W6_WEIXIN_DISPATCH_SCENARIO) {
  await scenario(process.env.W6_WEIXIN_DISPATCH_SCENARIO);
} else {
  for (const phase of ['extraction', 'mapper']) test(`W6 Weixin poll observes original ${phase} rejection and continues without replay`, () => {
    const result = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url)], {
      encoding: 'utf8', timeout: 15000, env: { ...process.env, W6_WEIXIN_DISPATCH_SCENARIO: phase, NODE_OPTIONS: '' },
    });
    assert.equal(result.signal, null, result.stderr);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /"unhandled":0,"diagnostics":1/);
  });
}
