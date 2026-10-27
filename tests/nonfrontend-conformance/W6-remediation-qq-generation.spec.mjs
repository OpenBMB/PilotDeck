import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture(fetchImpl) {
  const sockets = []; const timeouts = new Map(); const intervals = new Map(); let sequence = 0;
  class Socket extends EventEmitter {
    static OPEN = 1;
    readyState = 1; sent = []; closed = 0;
    constructor(url) { super(); this.url = url; sockets.push(this); }
    send(raw) { this.sent.push(JSON.parse(raw)); }
    close() { this.closed++; this.readyState = 3; }
    message(data) { this.emit('message', Buffer.from(JSON.stringify(data))); }
  }
  const source = ts.transpileModule(readFileSync(new URL('../../src/adapters/channel/qq/qqbot-gateway.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(source, { exports, require(name) {
    if (name === 'ws') return Socket;
    if (name === 'node:events') return { EventEmitter };
    if (name === 'node:crypto') return { randomUUID: () => 'fixture' };
    if (name.endsWith('/catchLogging.js')) return { logCaughtError() {} };
    throw new Error(`Unexpected import ${name}`);
  }, fetch: fetchImpl ?? (async url => ({ ok: true, json: async () => String(url).includes('getAppAccessToken')
    ? { access_token: 'fixture-token', expires_in: '3600' } : { url: 'ws://fixture.invalid' } })),
  setTimeout(callback, ms) { const id = ++sequence; timeouts.set(id, { callback, ms }); return id; },
  clearTimeout(id) { timeouts.delete(id); },
  setInterval(callback, ms) { const id = ++sequence; intervals.set(id, { callback, ms }); return id; },
  clearInterval(id) { intervals.delete(id); }, AbortController, AbortSignal, console, Date, Buffer }, { filename: 'original-qqbot-gateway.cjs' });
  const gateway = new exports.QQBotGateway({ appId: 'fixture', clientSecret: 'fixture' }); gateway.on('error', () => {});
  return { gateway, sockets, timeouts, intervals };
}

for (const phase of ['token', 'gateway']) test(`QQ close during ${phase} acquisition prevents late socket and timer publication`, async () => {
  const gate = deferred(); const entered = deferred(); let requests = 0;
  const f = fixture(async url => {
    requests++; const token = String(url).includes('getAppAccessToken');
    return { ok: true, json: async () => { if ((phase === 'token') === token) { entered.resolve(); await gate.promise; }
      return token ? { access_token: 'fixture-token', expires_in: '3600' } : { url: 'ws://fixture.invalid' }; } };
  });
  const connecting = f.gateway.connect(); await entered.promise; f.gateway.close(); gate.resolve();
  try { await connecting; assert.equal(f.sockets.length, 0); assert.equal(f.timeouts.size, 0); assert.equal(requests, phase === 'token' ? 1 : 2); }
  finally { f.gateway.close(); }
});

test('QQ retired socket events cannot dispatch, stop replacement heartbeat or reconnect', async () => {
  const f = fixture(); const groups = []; let connected = 0;
  f.gateway.on('group_message', event => groups.push(event)); f.gateway.on('connected', () => connected++);
  try {
    await f.gateway.connect(); const old = f.sockets[0];
    await f.gateway.connect(); const current = f.sockets[1]; current.message({ op: 0, t: 'READY', d: { session_id: 'current' } });
    const before = f.timeouts.size; assert.equal(f.intervals.size, 1);
    old.emit('open'); old.message({ op: 0, t: 'GROUP_AT_MESSAGE_CREATE', d: { id: 'retired' } }); old.emit('close', 1006);
    assert.equal(connected, 0); assert.deepEqual(groups, []); assert.equal(f.intervals.size, 1); assert.equal(f.timeouts.size, before);
    assert.equal(old.closed, 1, 'replacement releases old socket');
  } finally { f.gateway.close(); }
});

test('QQ close retires invalid-session identify timer before reconnect', async () => {
  const f = fixture();
  try {
    await f.gateway.connect(); f.sockets[0].message({ op: 9 });
    const delayed = [...f.timeouts.values()].find(timer => timer.ms === 2000); assert.ok(delayed);
    f.gateway.close(); assert.equal(f.timeouts.size, 0, 'close must own the invalid-session timer');
    await f.gateway.connect(); delayed.callback(); await flush();
    assert.deepEqual(f.sockets[1].sent, [], 'retired timer cannot identify replacement socket');
  } finally { f.gateway.close(); }
});

test('QQ current socket identifies, dispatches, heartbeats and resumes through original protocol', async () => {
  const f = fixture(); const groups = []; const direct = []; let reconnects = 0;
  f.gateway.on('group_message', data => groups.push(data.id)); f.gateway.on('c2c_message', data => direct.push(data.id));
  f.gateway.on('reconnecting', () => reconnects++);
  try {
    await f.gateway.connect(); const first = f.sockets[0];
    first.message({ op: 10, d: { heartbeat_interval: 1234 } }); assert.equal(first.sent[0].op, 2);
    first.message({ op: 0, t: 'READY', s: 5, d: { session_id: 'original-session' } });
    first.message({ op: 0, t: 'GROUP_AT_MESSAGE_CREATE', s: 6, d: { id: 'group' } });
    first.message({ op: 0, t: 'C2C_MESSAGE_CREATE', s: 7, d: { id: 'direct' } });
    assert.deepEqual(groups, ['group']); assert.deepEqual(direct, ['direct']);
    const heartbeat = [...f.intervals.values()][0]; assert.equal(heartbeat.ms, 1234); heartbeat.callback();
    assert.equal(first.sent.at(-1).op, 1); assert.equal(first.sent.at(-1).d, 7);
    first.emit('close', 1006); assert.equal(f.intervals.size, 0);
    const reconnect = [...f.timeouts.entries()].find(([, timer]) => timer.ms === 5000); assert.ok(reconnect);
    f.timeouts.delete(reconnect[0]); reconnect[1].callback(); await flush();
    assert.equal(reconnects, 1); assert.equal(f.sockets.length, 2);
    const next = f.sockets[1]; next.message({ op: 10 });
    assert.equal(next.sent[0].op, 6); assert.equal(next.sent[0].d.session_id, 'original-session');
    next.message({ op: 0, t: 'RESUMED' }); assert.equal(f.intervals.size, 1);
    const before = next.sent.length; heartbeat.callback(); assert.equal(next.sent.length, before, 'retired heartbeat cannot send through replacement');
    next.message({ op: 9 }); next.message({ op: 9 });
    assert.equal([...f.timeouts.values()].filter(timer => timer.ms === 2000).length, 1);
  } finally { f.gateway.close(); }
  assert.equal(f.intervals.size, 0); assert.equal(f.timeouts.size, 0);
});

test('QQ raw dispatch listener closing gateway prevents ready state and heartbeat publication', async () => {
  const f = fixture(); let ready = 0;
  f.gateway.on('raw_dispatch', () => f.gateway.close()); f.gateway.on('ready', () => ready++);
  await f.gateway.connect(); f.sockets[0].message({ op: 0, t: 'READY', d: { session_id: 'retired' } });
  assert.equal(ready, 0); assert.equal(f.intervals.size, 0); assert.equal(f.timeouts.size, 0);
});

test('QQ disconnected listener closing gateway prevents reconnect publication', async () => {
  const f = fixture(); f.gateway.on('disconnected', () => f.gateway.close());
  await f.gateway.connect(); f.sockets[0].emit('close', 1006);
  assert.equal(f.timeouts.size, 0); assert.equal(f.intervals.size, 0);
});

test('QQ older acquisition cannot replace current token or socket after a newer connect', async () => {
  const gate = deferred(); const entered = deferred(); let tokens = 0; let firstSignal;
  const f = fixture(async (url, options) => {
    if (!String(url).includes('getAppAccessToken')) return { ok: true, json: async () => ({ url: 'ws://fixture.invalid' }) };
    const ordinal = ++tokens;
    return { ok: true, json: async () => {
      if (ordinal === 1) { firstSignal = options.signal; entered.resolve(); await gate.promise; }
      return { access_token: `token-${ordinal}`, expires_in: '3600' };
    } };
  });
  const old = f.gateway.connect(); await entered.promise;
  try {
    await f.gateway.connect(); assert.equal(firstSignal.aborted, true);
    gate.resolve(); await old; assert.equal(f.sockets.length, 1); assert.equal(f.gateway.tokenInfo.accessToken, 'token-2');
  } finally { gate.resolve(); await old; f.gateway.close(); }
});

test('QQ failed gateway acquisition clears its admitted token refresh resources', async () => {
  const f = fixture(async url => String(url).includes('getAppAccessToken')
    ? { ok: true, json: async () => ({ access_token: 'fixture', expires_in: '3600' }) }
    : { ok: false, status: 503 });
  await assert.rejects(f.gateway.connect(), /getGateway failed: 503/);
  assert.equal(f.timeouts.size, 0); assert.equal(f.sockets.length, 0); f.gateway.close();
});

test('QQ close during send token acquisition admits no outbound message', async () => {
  const gate = deferred(); const entered = deferred(); let sends = 0;
  const f = fixture(async url => {
    if (String(url).includes('/messages')) { sends++; return { ok: true }; }
    entered.resolve(); await gate.promise;
    return { ok: true, json: async () => ({ access_token: 'fixture', expires_in: '3600' }) };
  });
  const sending = f.gateway.sendGroupMessage('fixture', 'fixture'); await entered.promise;
  f.gateway.close(); gate.resolve(); await assert.rejects(sending, /closed before message admission/);
  assert.equal(sends, 0); assert.equal(f.timeouts.size, 0);
});

test('QQ token refresh acquires a fresh token and retired refresh cannot publish another timer', async () => {
  let tokens = 0; const gate = deferred(); const entered = deferred();
  const f = fixture(async url => {
    const token = String(url).includes('getAppAccessToken');
    if (token && ++tokens === 2) { entered.resolve(); await gate.promise; }
    return { ok: true, json: async () => token ? { access_token: `token-${tokens}`, expires_in: '3600' } : { url: 'ws://fixture.invalid' } };
  });
  try {
    await f.gateway.connect(); const refresh = [...f.timeouts.entries()].find(([, timer]) => timer.ms > 300000);
    assert.ok(refresh); f.timeouts.delete(refresh[0]); refresh[1].callback(); await entered.promise;
    assert.equal(tokens, 2); f.gateway.close(); gate.resolve(); await flush();
    assert.equal(f.timeouts.size, 0); assert.equal(f.gateway.tokenInfo.accessToken, 'token-1');
  } finally { gate.resolve(); f.gateway.close(); }
});

for (const kind of ['Group', 'C2C']) test(`QQ ${kind} send preserves original payload and HTTP error without replay`, async () => {
  const requests = []; let fail = false;
  const f = fixture(async (url, options) => {
    if (String(url).includes('/messages')) {
      requests.push({ url, options }); return { ok: !fail, status: 503,
        arrayBuffer: async () => new ArrayBuffer(0), text: async () => 'original send failure' };
    }
    return { ok: true, json: async () => String(url).includes('getAppAccessToken')
      ? { access_token: 'fixture-token', expires_in: '3600' } : { url: 'ws://fixture.invalid' } };
  });
  try {
    await f.gateway.connect(); await f.gateway[`send${kind}Message`]('original-id', 'original content', 'reply-id', 3);
    assert.ok(String(requests[0].url).includes(kind === 'Group' ? '/groups/original-id/' : '/users/original-id/'));
    assert.equal(requests[0].options.headers.Authorization, 'QQBot fixture-token');
    assert.deepEqual(JSON.parse(requests[0].options.body), { content: 'original content', msg_type: 0, msg_id: 'reply-id', msg_seq: 3 });
    fail = true; await assert.rejects(f.gateway[`send${kind}Message`]('original-id', 'fail'), /503 original send failure/);
    assert.equal(requests.length, 2);
  } finally { f.gateway.close(); }
});
