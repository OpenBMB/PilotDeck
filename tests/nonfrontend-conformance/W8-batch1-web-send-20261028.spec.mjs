import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {EventEmitter} from 'node:events';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {createWebSocketSendOwner} from '../../ui/server/services/webSocketSendOwner.js';
import {createWebChatRequestOwner} from '../../ui/server/services/webChatRequestOwner.js';

test('W8 batch1 original Web connection bounds output admission for a slow socket', () => {
  const file = fs.readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const statement = parsed.statements.find(node => ts.isExpressionStatement(node) &&
    ts.isCallExpression(node.expression) && node.expression.expression.getText(parsed) === 'wss.on' &&
    node.expression.arguments[0]?.text === 'connection');
  let connected, sends = 0, terminated = 0;
  const socket = Object.assign(new EventEmitter(), {readyState: 1, bufferedAmount: 8 * 1024 * 1024,
    send() {sends++;}, terminate() {terminated++; this.readyState = 3; this.emit('close');}});
  const context = vm.createContext({URL, console: {log() {}},
    webSocketSends: createWebSocketSendOwner(),
    wss: {on(name, callback) {connected = callback;}},
    handleChatConnection(ws) {ws.send('original-frame');}, handleShellConnection() {}, handlePluginWsProxy() {},
  });
  vm.runInContext(statement.getText(parsed), context);
  connected(socket, {url: '/ws'});
  assert.equal(sends, 0, 'slow socket must not admit another output frame beyond the byte budget');
  assert.equal(terminated, 1);
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'web-send-red-green.json'), JSON.stringify({sends, terminated,
    limits: 'Original Web connection routing body with controlled bufferedAmount/socket. Native loopback checked separately.',
  }, null, 2));
});

test('W8 batch1 Web send shutdown waits admitted callbacks and refuses later sends', async () => {
  const owner = createWebSocketSendOwner({maxBufferedBytes: 128});
  const callbacks = [], caller = [];
  const socket = Object.assign(new EventEmitter(), {readyState: 1, bufferedAmount: 0,
    send(data, options, callback) {callbacks.push(callback);}, terminate() {assert.fail('healthy socket');}});
  owner.attach(socket); owner.attach(socket);
  assert.equal(socket.send('first', error => caller.push(error)), true);
  assert.equal(socket.send(Buffer.from('second'), {binary: true}), true);
  const disposing = owner.disposeAsync();
  assert.equal(owner.disposeAsync(), disposing);
  let settled = false;
  disposing.then(() => {settled = true;});
  assert.equal(socket.send('late', error => caller.push(error)), false);
  callbacks[0]();
  await new Promise(setImmediate);
  assert.equal(settled, false);
  callbacks[1]();
  await disposing;
  assert.equal(callbacks.length, 2);
  assert.equal(caller[0].message, 'WebSocket output is shutting down.');
  assert.equal(caller[1], undefined);
});

test('W8 batch1 Web send drain preserves original callback error and closes unconfirmed writes', async () => {
  const owner = createWebSocketSendOwner();
  let callback;
  const socket = Object.assign(new EventEmitter(), {readyState: 1, bufferedAmount: 0,
    send(data, options, fn) {callback = fn;}, terminate() {}});
  owner.attach(socket);
  socket.send('pending');
  const draining = owner.disposeAsync();
  const original = new Error('original write failure');
  callback(original);
  await assert.rejects(draining, error => error === original);
  assert.equal(owner.disposeAsync(), draining);
  const second = createWebSocketSendOwner();
  // A fresh actual socket has its own send implementation and pending callbacks.
  const closed = Object.assign(new EventEmitter(), {readyState: 1, bufferedAmount: 0, send() {}, terminate() {}});
  second.attach(closed);
  closed.send('unconfirmed');
  const closing = second.disposeAsync();
  closed.emit('close');
  await assert.rejects(closing, /closed before send confirmation/);
  const historical = createWebSocketSendOwner();
  const failed = Object.assign(new EventEmitter(), {readyState: 1, bufferedAmount: 0,
    send(data, options, done) {done(original);}, terminate() {}});
  historical.attach(failed);
  failed.send('failed before shutdown');
  await assert.rejects(historical.disposeAsync(), error => error === original);
});

test('W8 batch1 shutdown rejects new Web connections before route handlers', async () => {
  const file = fs.readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const statement = parsed.statements.find(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) &&
    node.expression.expression.getText(parsed) === 'wss.on' && node.expression.arguments[0]?.text === 'connection');
  const owner = createWebSocketSendOwner();
  await owner.disposeAsync();
  let connected, terminated = 0;
  const socket = Object.assign(new EventEmitter(), {readyState: 1, send() {}, terminate() {terminated++;}});
  const context = vm.createContext({webSocketSends: owner, URL, console: {log() {}},
    wss: {on(name, callback) {connected = callback;}},
    handleChatConnection() {assert.fail('shutdown chat handler');}, handleShellConnection() {assert.fail('shutdown shell handler');},
  });
  vm.runInContext(statement.getText(parsed), context);
  connected(socket, {url: '/ws'});
  assert.equal(terminated, 1);
});

test('W8 batch1 shutdown refuses new messages on an existing original chat connection', async () => {
  const file = fs.readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const source = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleChatConnection').getText(parsed);
  const callbacks = new Map();
  const socket = {on(name, fn) {callbacks.set(name, fn);}};
  const owner = createWebSocketSendOwner();
  const context = vm.createContext({webSocketSends: owner, connectedClients: new Set(), console: {log() {}},
    webChatRequests: createWebChatRequestOwner(),
    WebSocketWriter: class {}, broadcastChatFrame() {}, normalizeSessionId: value => value,
    sessionWatchRegistry: {watch() {assert.fail('shutdown must not admit watch or command');}},
    runChatViaGateway() {assert.fail('shutdown must not admit Gateway command');},
  });
  vm.runInContext(source + '\nglobalThis.connect = handleChatConnection;', context);
  context.connect(socket, {user: {id: 'owner'}});
  await owner.disposeAsync();
  await callbacks.get('message')(JSON.stringify({type: 'pilotdeck-command', command: 'late', options: {sessionId: 'original'}}));
  await callbacks.get('message')(JSON.stringify({type: 'watch-session', sessionId: 'original'}));
  const shell = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleShellConnection').getText(parsed);
  const shellContext = vm.createContext({webSocketSends: owner, console: {log() {}},
    terminalPty: {spawn() {assert.fail('shutdown must not admit shell process');}},
  });
  vm.runInContext(shell + '\nglobalThis.connect = handleShellConnection;', shellContext);
  shellContext.connect(socket);
  await callbacks.get('message')(JSON.stringify({type: 'init', projectPath: '/fixture', isPlainShell: true, initialCommand: 'cat'}));
});

test('W8 batch1 real loopback slow WebSocket is bounded and healthy writes drain', async () => {
  const require = createRequire(new URL('../../ui/package.json', import.meta.url));
  const {WebSocketServer, WebSocket} = require('ws');
  const server = new WebSocketServer({host: '127.0.0.1', port: 0});
  await new Promise(resolve => server.once('listening', resolve));
  const owner = createWebSocketSendOwner({maxBufferedBytes: 128 * 1024});
  let peer;
  const accepted = new Promise(resolve => server.once('connection', socket => {peer = socket; owner.attach(socket); resolve();}));
  const client = new WebSocket('ws://127.0.0.1:' + server.address().port);
  await new Promise((resolve, reject) => {client.once('open', resolve); client.once('error', reject);});
  await accepted;
  try {
    const received = new Promise(resolve => client.once('message', data => resolve(data.toString())));
    const ack = new Promise((resolve, reject) => peer.send('healthy', error => error ? reject(error) : resolve()));
    assert.equal(await received, 'healthy');
    await ack;
    client.pause();
    const chunk = Buffer.alloc(32 * 1024, 97);
    let admitted = 0, refused = false, maxObserved = 0;
    for (let i = 0; i < 2048; i++) {
      const accepted = peer.send(chunk);
      maxObserved = Math.max(maxObserved, peer.bufferedAmount);
      if (!accepted) {refused = true; break;}
      admitted++;
      await new Promise(setImmediate);
    }
    assert.equal(refused, true, 'real paused socket must hit bounded admission before 64MiB');
    assert.ok(admitted > 0);
    assert.ok(maxObserved > 0, 'native socket must actually develop a backlog');
    assert.ok(maxObserved <= 128 * 1024);
    const drain = owner.disposeAsync();
    await assert.rejects(drain, /closed before send confirmation|write|socket|ECONNRESET/i);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'web-send-loopback.json'), JSON.stringify({
      admitted, maxObserved, maxBufferedBytes: 128 * 1024, refused, healthyReceived: true,
      limits: 'Real local ws client paused via public pause API; bounded send owner on server. Local write callback only,not browser ACK.',
    }, null, 2));
  } finally {
    client.resume(); client.terminate();
    for (const socket of server.clients) socket.terminate();
    await new Promise(resolve => server.close(resolve));
  }
});
