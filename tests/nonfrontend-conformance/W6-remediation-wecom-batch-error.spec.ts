import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { WeComChannel } from '../../src/adapters/channel/wecom/WeComChannel.js';
import { WeComSessionMapper } from '../../src/adapters/channel/wecom/WeComSessionMapper.js';

const tick = () => new Promise<void>(resolve => setImmediate(resolve));
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 2000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, 'Original callback did not reach its controlled gate');
    await new Promise(resolve => setTimeout(resolve, 2));
  }
}

async function scenario(phase: string, delay: number) {
  const sockets: EventEmitter[] = [], rejected: unknown[] = [], turns: string[] = [];
  const logs: Array<{ message: string; data?: Record<string, unknown> }> = [];
  const failure = Object.assign(new Error('original batch failure'), { code: 'W6_ORIGINAL_BATCH' });
  process.on('unhandledRejection', error => rejected.push(error));
  class Socket extends EventEmitter {
    readyState = 1;
    constructor() { super(); sockets.push(this); queueMicrotask(() => this.emit('open')); }
    send(raw: string) {
      const request = JSON.parse(raw);
      assert.equal(request.cmd, 'aibot_subscribe', 'No platform message send is expected');
      queueMicrotask(() => this.emit('message', Buffer.from(JSON.stringify({
        headers: request.headers, body: { errcode: 0 },
      }))));
    }
    close() { this.readyState = 3; this.emit('close'); }
  }
  let mappings = 0, commands = 0;
  const mapper = new WeComSessionMapper(), resolve = mapper.resolve.bind(mapper);
  mapper.resolve = input => {
    mappings++;
    if (phase === 'mapper' && mappings === 1) throw failure;
    return resolve(input);
  };
  const channel = new WeComChannel({ mapper, botKey: 'local', webSocketCtor: Socket,
    extra: { secret: 'local', dm_policy: 'open', text_batch_delay_ms: delay } });
  if (phase === 'command') {
    const command = (channel as any).handleCommandIfNeeded.bind(channel);
    Object.assign(channel, { async handleCommandIfNeeded(...args: unknown[]) {
      if (++commands === 1) throw failure;
      return command(...args);
    } });
  }
  const handle = await channel.start({ gateway: { async *submitTurn(input: { message: string }) {
    turns.push(input.message);
  } } as never, logger: { info() {}, warn() {}, error(message, data) { logs.push({ message, data }); } } });
  const emit = (id: string, text: string) => sockets[0]!.emit('message', Buffer.from(JSON.stringify({
    cmd: 'aibot_msg_callback', headers: { req_id: id },
    body: { msgid: id, from: { userid: 'original-user' }, chattype: 'single',
      msgtype: 'text', text: { content: text } },
  })));
  try {
    emit('failed', 'failed input');
    await until(() => phase === 'mapper' ? mappings === 1 : commands === 1);
    await tick(); await tick();
    emit('recovery', 'recovery input');
    await until(() => turns.length === 1);
    await tick();
    await handle.stop();
    assert.deepEqual(rejected, [], 'Original batch dispatch rejection must be observed');
    const diagnostics = logs.filter(row => row.message === 'adapters/channel/wecom/WeComChannel.textBatchDispatch');
    assert.equal(diagnostics.length, 1);
    assert.deepEqual(diagnostics[0]!.data?.error, { name: 'Error', code: 'W6_ORIGINAL_BATCH' });
    assert.deepEqual(turns, ['recovery input']);
    assert.equal(mappings, 2, 'Failed input must not be replayed');
    for (const key of ['pending', 'pendingTextBatches', 'pendingTextBatchTimers', 'activeChats']) {
      assert.equal((channel as any)[key].size, 0, key);
    }
    console.log(JSON.stringify({ phase, delay, unhandled: rejected.length, diagnostics: diagnostics.length, turns, mappings }));
  } finally { await handle.stop(); for (const socket of sockets) socket.removeAllListeners(); }
}

if (process.env.W6_WECOM_BATCH_SCENARIO) {
  await scenario(process.env.W6_WECOM_BATCH_SCENARIO, Number(process.env.W6_WECOM_BATCH_DELAY));
} else {
  for (const phase of ['mapper', 'command']) for (const delay of [0, 5]) {
    test(`W6 WeCom ${delay ? 'timer' : 'immediate'} batch observes original ${phase} rejection and recovers`, () => {
      const result = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url)], {
        encoding: 'utf8', timeout: 15000, env: { ...process.env, NODE_OPTIONS: '',
          W6_WECOM_BATCH_SCENARIO: phase, W6_WECOM_BATCH_DELAY: String(delay) },
      });
      assert.equal(result.signal, null, result.stderr);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /"unhandled":0,"diagnostics":1/);
    });
  }
}
