import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import ts from 'typescript';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.ts';
import {createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';
import {createGatewayConnectionCache} from '../../ui/server/services/gatewayConnectionCache.js';

test('W8 batch1 original Gateway named global notifications reach Web without turn identity', async () => {
  const runtime = await startGatewayServer({gateway: {describeServer: () => ({})}, host: '127.0.0.1', port: 0, token: 'w8-local-notification-fixture'});
  const client = new GatewayWsClient({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
  const frames = [], globals = [];
  let observed;
  const received = new Promise(resolve => {observed = resolve;});
  const forward = createAlwaysOnTurnEventForwarder((sessionId, frame) => frames.push({sessionId, frame}),
    (name, payload) => globals.push({name, payload}));
  client.onNotification((name, payload) => {
    forward(name, payload);
    if (name === 'unrelated-global') observed();
  });
  const expected = [
    {name: 'config_changed', payload: {changedPaths: ['models.default'], changeClasses: ['runtime'], extra: {revision: 0}}},
    {name: 'worktree_created', payload: {runId: 'original-run', cwd: '/fixture/worktree'}},
    {name: 'worktree_removed', payload: {cwd: '/fixture/worktree'}},
  ];
  try {
    await client.connect();
    for (const row of expected) runtime.broadcastNotification(row.name, row.payload);
    runtime.broadcastNotification('unrelated-global', {ignored: true});
    await received;
    assert.deepEqual(globals, expected, 'named globals must not be discarded by the turn-only callback');
    assert.deepEqual(frames, [], 'global notification must not fabricate session_created or turn frames');
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'global-notifications.json'), JSON.stringify({
      globals, frames, limits: 'Actual original GatewayServer and GatewayWsClient over loopback; controlled Gateway capability object and Web sink, no browser/CLI config watcher or worktree process.',
    }, null, 2));
  } finally {
    client.close();
    await runtime.close();
  }
});

test('W8 batch1 original Web notification registration rebinds and broadcasts over loopback sockets', async () => {
  const bridge = fs.readFileSync(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('bridge.js', bridge, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const registration = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'registerAlwaysOnNotificationForwarding').getText(parsed).replace(/^export /, '');
  const cacheStatement = parsed.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(item => item.name.getText(parsed) === 'gatewayConnections')).getText(parsed);
  const index = fs.readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
  const indexParsed = ts.createSourceFile('index.js', index, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const broadcastNode = indexParsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'broadcastGatewayNotification');
  assert.ok(broadcastNode, 'Web entry needs a global notification recipient boundary');
  const require = createRequire(new URL('../../ui/package.json', import.meta.url));
  const {WebSocketServer} = require('ws');
  const webServer = new WebSocketServer({host: '127.0.0.1', port: 0});
  await once(webServer, 'listening');
  const runtime = await startGatewayServer({gateway: {describeServer: () => ({})}, host: '127.0.0.1', port: 0, token: 'w8-local-registration-fixture'});
  const connectedClients = new Set();
  let webClient, gateway, accepting = true;
  const deadClient = {readyState: 3, send() {assert.fail('closed Web client must not receive global notification');}};
  connectedClients.add(deadClient);
  const notifications = [], turnFrames = [];
  const context = vm.createContext({
    connectedClients, WebSocket: {OPEN: 1}, createAlwaysOnTurnEventForwarder, createGatewayConnectionCache,
    gatewayChatOperations: {isDisposed: false},
    gatewayNotificationHandlers: new Set(), console: {log() {}, warn() {}},
    reconnectActiveInteractionsAfterGatewayReconnect: async () => {}, interactionBindingFromGateway: () => null,
    connectWithRetry: async () => {
      assert.equal(accepting, true);
      gateway = new GatewayWsClient({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
      gateway.onNotification((name, payload) => notifications.push({name, payload}));
      await gateway.connect();
      return gateway;
    },
  });
  vm.runInContext(cacheStatement + '\nglobalThis.cache = gatewayConnections; globalThis.ensureGateway = () => gatewayConnections.get();\n'
    + broadcastNode.getText(indexParsed) + '\n' + registration + '\nglobalThis.register = registerAlwaysOnNotificationForwarding; globalThis.broadcast = broadcastGatewayNotification;', context);
  try {
    const accepted = once(webServer, 'connection');
    webClient = new WebSocket('ws://127.0.0.1:' + webServer.address().port);
    await new Promise((resolve, reject) => {webClient.addEventListener('open', resolve, {once: true}); webClient.addEventListener('error', reject, {once: true});});
    const [socket] = await accepted;
    connectedClients.add(socket);
    context.register(connectedClients, (sessionId, frame) => turnFrames.push({sessionId, frame}), context.broadcast);
    await context.cache.get();
    const receive = () => new Promise(resolve => webClient.addEventListener('message', event => resolve(JSON.parse(event.data)), {once: true}));
    const first = receive();
    runtime.broadcastNotification('config_changed', {changedPaths: ['agent.model'], changeClasses: ['runtime']});
    assert.deepEqual(await first, {type: 'config_changed', payload: {changedPaths: ['agent.model'], changeClasses: ['runtime']}});
    const original = gateway;
    const disconnected = new Promise(resolve => original.onDisconnect(resolve));
    original.close();
    await disconnected;
    assert.equal(context.cache.current(), null);
    await context.cache.get();
    assert.notEqual(gateway, original);
    const rebound = receive();
    runtime.broadcastNotification('worktree_created', {runId: 'original-run', cwd: '/fixture/rebound'});
    assert.deepEqual(await rebound, {type: 'worktree_created', payload: {runId: 'original-run', cwd: '/fixture/rebound'}});
    const removed = receive();
    runtime.broadcastNotification('worktree_removed', {cwd: '/fixture/rebound'});
    assert.deepEqual(await removed, {type: 'worktree_removed', payload: {cwd: '/fixture/rebound'}});
    assert.equal(notifications.length, 3);
    assert.equal(turnFrames.length, 0);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'global-notifications-web.json'), JSON.stringify({
      notifications, turnFrames, rebound: true, closedClientSkipped: true,
      limits: 'Original register/cache configuration/broadcast functions in VM; actual Gateway server/client and WebSocketServer/browser-style client over loopback. Gateway describeServer and interaction recovery controlled; no browser renderer, CLI config watcher or worktree process.',
    }, null, 2));
  } finally {
    accepting = false;
    context.gatewayNotificationHandlers.clear();
    gateway?.close();
    if (webClient) webClient.close();
    for (const client of webServer.clients) client.terminate();
    await new Promise(resolve => webServer.close(resolve));
    await runtime.close();
  }
});
