import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { GatewayWsClient } from '../../src/gateway/client/GatewayWsClient.ts';
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from '../../src/gateway/protocol/version.ts';

const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function fixture(t) {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  t.after(async () => {
    for (const socket of server.clients) socket.terminate();
    await new Promise(resolve => server.close(resolve));
  });
  await once(server, 'listening');
  const connected = deferred(), received = [], waiters = [];
  server.on('connection', socket => {
    connected.resolve(socket);
    socket.on('message', data => {
      const frame = JSON.parse(String(data)); received.push(frame);
      if (frame.type === 'hello') {
        assert.equal(frame.protocolVersion, PILOTDECK_GATEWAY_PROTOCOL_VERSION);
        socket.send(JSON.stringify({ type: 'hello_ok', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
          serverVersion: 'controlled', serverInfo: {} }));
      }
      for (const waiter of [...waiters]) if (received.length >= waiter.count) waiter.resolve();
    });
  });
  const client = new GatewayWsClient({ url: 'ws://127.0.0.1:' + server.address().port, token: 'W6-only' });
  t.after(() => client.close());
  await client.connect();
  return { server, client, socket: await connected.promise, received,
    waitFor(count) { if (received.length >= count) return Promise.resolve(); return new Promise(resolve => waiters.push({ count, resolve })); } };
}

test('Native socket disconnect rejects every pending request and stream with one original error', { timeout: 10000 }, async t => {
  const f = await fixture(t), observed = [];
  const disconnected = deferred();
  f.client.onDisconnect(error => { observed.push(error); throw new Error('observer'); });
  f.client.onDisconnect(error => { observed.push(error); disconnected.resolve(error); });
  const requests = [f.client.request('list_projects', {}), f.client.request('list_sessions', {})];
  const streams = [f.client.stream('submit_turn', {}), f.client.stream('submit_turn', {})];
  const iterators = streams.map(stream => stream[Symbol.asyncIterator]());
  const outcomes = [...requests, ...iterators.map(iterator => iterator.next())].map(promise =>
    promise.then(value => ({ value }), error => ({ error })));
  await f.waitFor(5);
  f.socket.close(1000, 'controlled');
  const error = await disconnected.promise;
  assert.match(error.message, /Gateway WebSocket closed/);
  const results = await Promise.all(outcomes);
  assert.ok(results.every(result => result.error === error));
  assert.deepEqual(observed, [error, error]);
  for (const iterator of iterators) await assert.rejects(iterator.next(), cause => cause === error);
  let late; f.client.onDisconnect(cause => { late = cause; });
  assert.equal(late, error);
  assert.throws(() => f.client.request('list_projects', {}), /not connected/);
  assert.throws(() => f.client.stream('submit_turn', {}), /not connected/);
  f.client.close(); assert.equal(observed.length, 2);
});

test('Native stream keeps admitted event then rejects waiting continuation after physical close', { timeout: 10000 }, async t => {
  const f = await fixture(t);
  const iterator = f.client.stream('submit_turn', {})[Symbol.asyncIterator]();
  await f.waitFor(2);
  const request = f.received.find(frame => frame.type === 'request');
  const event = { type: 'text', text: 'before close', sessionKey: 'selected' };
  f.socket.send(JSON.stringify({ type: 'event', id: request.id, event }));
  assert.deepEqual(await iterator.next(), { done: false, value: event });
  const next = iterator.next().then(value => ({ value }), error => ({ error }));
  f.socket.terminate();
  const outcome = await next; assert.match(outcome.error?.message, /Gateway WebSocket closed/);
  assert.equal(f.received.filter(frame => frame.type === 'request').length, 1);
});

test('Reconnect after confirmed close uses a new canonical connection without replaying old request', { timeout: 10000 }, async t => {
  const f = await fixture(t), disconnected = deferred();
  f.client.onDisconnect(disconnected.resolve);
  f.socket.close(); await disconnected.promise;
  const second = once(f.server, 'connection');
  await f.client.connect();
  const [socket] = await second;
  socket.on('message', data => {
    const frame = JSON.parse(String(data));
    if (frame.type === 'request') socket.send(JSON.stringify({ type: 'response', id: frame.id, ok: true, result: { selected: true } }));
  });
  assert.deepEqual(await f.client.request('list_projects', {}), { selected: true });
  assert.equal(f.received.filter(frame => frame.type === 'hello').length, 2);
  assert.equal(f.received.filter(frame => frame.type === 'request').length, 1);
});

test('Repeated connect reuses the admitted socket without orphaning pending work', { timeout: 10000 }, async t => {
  const f = await fixture(t);
  const pending = f.client.request('list_projects', {}).then(value => ({ value }), error => ({ error }));
  await f.waitFor(2);
  const [first, second] = await Promise.all([f.client.connect(), f.client.connect()]);
  assert.equal(first, second);
  assert.equal(f.server.clients.size, 1, 'repeated connect must not replace a live socket');
  assert.equal(f.received.filter(frame => frame.type === 'hello').length, 1);
  const request = f.received.find(frame => frame.type === 'request');
  f.socket.send(JSON.stringify({ type: 'response', id: request.id, ok: true, result: 'original pending' }));
  assert.deepEqual(await pending, { value: 'original pending' });
});

test('Concurrent initial connects share one handshake until exact hello completion', { timeout: 10000 }, async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  t.after(async () => { for (const socket of server.clients) socket.terminate(); await new Promise(resolve => server.close(resolve)); });
  await once(server, 'listening');
  const hello = deferred(); let helloCount = 0;
  server.on('connection', socket => socket.on('message', data => {
    if (JSON.parse(String(data)).type === 'hello') { helloCount++; hello.resolve(socket); }
  }));
  const client = new GatewayWsClient({ url: 'ws://127.0.0.1:' + server.address().port, token: 'W6-only' });
  t.after(() => client.close());
  const first = client.connect(), second = client.connect();
  assert.equal(first, second);
  let settled = false; void first.then(() => { settled = true; });
  const socket = await hello.promise; await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false); assert.equal(server.clients.size, 1); assert.equal(helloCount, 1);
  socket.send(JSON.stringify({ type: 'hello_ok', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
    serverVersion: 'controlled', serverInfo: {}, interactionBinding: { id: 'original' } }));
  const result = await first;
  assert.equal(await second, result); assert.deepEqual(client.interactionBinding, { id: 'original' });
  assert.equal(await client.connect(), result); assert.equal(helloCount, 1);
});

test('Reconnect waits for physical close confirmation before acquiring a replacement socket', { timeout: 10000 }, async t => {
  const f = await fixture(t), disconnected = deferred(); f.client.onDisconnect(disconnected.resolve);
  f.client.close();
  await assert.rejects(f.client.connect(), /closing/);
  await disconnected.promise;
  assert.equal(f.received.filter(frame => frame.type === 'hello').length, 1);
  await f.client.connect();
  assert.equal(f.received.filter(frame => frame.type === 'hello').length, 2);
});

test('Timed-out hello closes its admitted socket and permits one later fresh handshake', { timeout: 10000 }, async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  t.after(async () => { for (const socket of server.clients) socket.terminate(); await new Promise(resolve => server.close(resolve)); });
  await once(server, 'listening');
  let acceptHello = false;
  const received = deferred();
  server.on('connection', socket => socket.on('message', data => {
    if (JSON.parse(String(data)).type !== 'hello') return;
    if (!acceptHello) received.resolve(socket);
    else socket.send(JSON.stringify({ type: 'hello_ok', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
      serverVersion: 'controlled', serverInfo: {} }));
  }));
  const client = new GatewayWsClient({ url: 'ws://127.0.0.1:' + server.address().port, token: 'W6-only' });
  t.after(() => client.close());
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = client.connect(), rejected = assert.rejects(pending, /hello timed out/);
  const socket = await received.promise, closed = once(socket, 'close');
  t.mock.timers.tick(10000); await rejected; t.mock.timers.reset();
  await closed;
  assert.equal(server.clients.size, 0);
  acceptHello = true; await client.connect(); assert.equal(server.clients.size, 1);
});

test('Native failed upgrade releases connection admission and permits a fresh canonical handshake', { timeout: 10000 }, async t => {
  const http = createServer(), server = new WebSocketServer({ noServer: true });
  let refuse = true, upgrades = 0;
  http.on('upgrade', (request, socket, head) => {
    upgrades++;
    if (refuse) { socket.destroy(); return; }
    server.handleUpgrade(request, socket, head, peer => server.emit('connection', peer));
  });
  server.on('connection', socket => socket.on('message', data => {
    const frame = JSON.parse(String(data)); assert.equal(frame.type, 'hello');
    assert.equal(frame.protocolVersion, PILOTDECK_GATEWAY_PROTOCOL_VERSION);
    socket.send(JSON.stringify({ type: 'hello_ok', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
      serverVersion: 'controlled', serverInfo: {} }));
  }));
  http.listen(0, '127.0.0.1'); await once(http, 'listening');
  t.after(async () => {
    for (const socket of server.clients) socket.terminate();
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => http.close(resolve));
  });
  const client = new GatewayWsClient({ url: 'ws://127.0.0.1:' + http.address().port, token: 'W6-only' });
  t.after(() => client.close());
  await assert.rejects(client.connect(), /Failed to connect/);
  assert.equal(upgrades, 1); assert.equal(client.interactionBinding, undefined);
  refuse = false; await client.connect(); assert.equal(upgrades, 2); assert.equal(server.clients.size, 1);
});

test('Native close during hello preserves refusal reason and permits later handshake', { timeout: 10000 }, async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  t.after(async () => { for (const socket of server.clients) socket.terminate(); await new Promise(resolve => server.close(resolve)); });
  await once(server, 'listening');
  let refuse = true, hellos = 0;
  server.on('connection', socket => socket.on('message', data => {
    const frame = JSON.parse(String(data)); assert.equal(frame.type, 'hello'); hellos++;
    if (refuse) socket.close(1008, 'controlled hello refusal');
    else socket.send(JSON.stringify({ type: 'hello_ok', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
      serverVersion: 'controlled', serverInfo: {} }));
  }));
  const client = new GatewayWsClient({ url: 'ws://127.0.0.1:' + server.address().port, token: 'W6-only' });
  t.after(() => client.close());
  await assert.rejects(client.connect(), /Gateway closed during hello: controlled hello refusal/);
  assert.equal(client.interactionBinding, undefined);
  refuse = false; await client.connect(); assert.equal(hellos, 2);
});
