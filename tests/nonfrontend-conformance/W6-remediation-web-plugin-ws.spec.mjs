import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { WebSocket, WebSocketServer } from 'ws';
import ts from 'typescript';

const source = readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
const ast = ts.createSourceFile('index.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const original = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handlePluginWsProxy').getText(ast);
function gate() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
function fixture(port, initialState = WebSocket.OPEN) {
  const created = [], sent = [], closes = [], errors = [];
  class ObservedWebSocket extends WebSocket {
    constructor(url) { super(url); created.push(this); }
  }
  const client = Object.assign(new EventEmitter(), { readyState: initialState,
    send(data) { sent.push(data); }, close(...args) { closes.push(args); this.readyState = WebSocket.CLOSED; this.emit('close'); } });
  const proxy = runInNewContext(`${original}\n;handlePluginWsProxy`, { WebSocket: ObservedWebSocket,
    getPluginPort: () => port, console: { log() {}, error(...args) { errors.push(args); } } });
  return { client, created, sent, closes, errors, run: (name = '/plugin-ws/example') => proxy(client, name) };
}

for (const event of ['close', 'error']) {
  test(`W6 plugin WebSocket downstream ${event} aborts original pending native handshake`, async () => {
    const entered = gate(), closed = gate(); let requestSocket; let opens = 0;
    const server = createServer();
    server.on('upgrade', (_req, socket) => {
      requestSocket = socket; socket.on('close', closed.resolve);
      socket.on('end', () => socket.end()); socket.resume(); entered.resolve();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const f = fixture(server.address().port);
    try {
      f.run(); const upstream = f.created[0]; upstream.on('open', () => { opens++; });
      await entered.promise; assert.equal(upstream.readyState, WebSocket.CONNECTING);
      const upstreamClosed = new Promise(resolve => upstream.once('close', resolve));
      // The existing proxy error handler observes ws's expected opening-handshake abort.
      upstream.on('error', () => {});
      f.client.readyState = WebSocket.CLOSED;
      f.client.emit(event, ...(event === 'error' ? [new Error('original downstream failure')] : []));
      assert.notEqual(upstream.readyState, WebSocket.CONNECTING, 'Retired downstream must abort its connecting upstream');
      await upstreamClosed; await closed.promise;
      assert.equal(upstream.readyState, WebSocket.CLOSED); assert.equal(opens, 0);
      assert.equal(f.created.length, 1); assert.deepEqual(f.sent, []); assert.deepEqual(f.closes, []);
      f.client.emit('close'); assert.equal(f.created.length, 1);
    } finally {
      for (const upstream of f.created) upstream.terminate(); requestSocket?.destroy();
      await new Promise(resolve => server.close(() => resolve()));
    }
  });
}

test('W6 plugin WebSocket already disconnected client never acquires upstream', () => {
  const f = fixture(1, WebSocket.CLOSED); f.run();
  try { assert.equal(f.created.length, 0); assert.equal(f.client.listenerCount('message'), 0); }
  finally { for (const upstream of f.created) { upstream.on('error', () => {}); upstream.terminate(); } }
});

test('W6 plugin WebSocket original native relay and open upstream close remain usable', async () => {
  const server = createServer(); const wss = new WebSocketServer({ server });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const connected = once(wss, 'connection'); const f = fixture(server.address().port);
  let peer;
  try {
    f.run(); const upstream = f.created[0]; [peer] = await connected; await once(upstream, 'open');
    const incoming = once(peer, 'message'); f.client.emit('message', 'original-client');
    assert.equal((await incoming)[0].toString(), 'original-client');
    const relayed = gate(); f.client.send = data => { f.sent.push(data); relayed.resolve(); };
    peer.send('original-plugin'); await relayed.promise;
    assert.equal(f.sent[0].toString(), 'original-plugin');
    const closed = once(upstream, 'close'); f.client.readyState = WebSocket.CLOSED; f.client.emit('close');
    await closed; assert.equal(f.created.length, 1); assert.equal(upstream.readyState, WebSocket.CLOSED);
  } finally {
    for (const upstream of f.created) upstream.terminate(); peer?.terminate();
    await new Promise(resolve => wss.close(() => resolve())); await new Promise(resolve => server.close(() => resolve()));
  }
});
