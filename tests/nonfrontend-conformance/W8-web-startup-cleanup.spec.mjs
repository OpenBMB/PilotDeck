import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import {TerminalSessionRegistry} from '../../ui/server/services/terminalSessionRegistry.js';
import {createWebSocketSendOwner} from '../../ui/server/services/webSocketSendOwner.js';
import {createWebChatRequestOwner} from '../../ui/server/services/webChatRequestOwner.js';
import {runChatViaGateway} from '../../ui/server/pilotdeck-bridge.js';
import * as bridge from '../../ui/server/pilotdeck-bridge.js';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.ts';

const file = readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const source = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startServer').getText(parsed);
const executable = source.replace("await import('./utils/globalChrome.js')", 'await importChrome()');
const pluginFile = readFileSync(new URL('../../ui/server/utils/plugin-process-manager.js', import.meta.url), 'utf8');
const pluginParsed = ts.createSourceFile('plugins.js', pluginFile, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const pluginStart = pluginParsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startEnabledPluginServers').getText(pluginParsed).replace(/^export /, '');

async function harness({ startupFailure = false, pluginFailure = false, listenerFailure = false,
  pluginStartup, pluginStop, watcherClose, knowledgeStop, terminalDispose, sendDispose, gatewayChatDispose, httpDispose } = {}) {
  const events = [];
  const exits = [];
  const processLike = Object.assign(new EventEmitter(), { env: {}, exit: code => exits.push(code) });
  const context = vm.createContext({
    AbortController, AggregateError, Promise, console: { log() {}, error() {} }, process: processLike,
    __dirname: '/private/ui/server', path: { join: (...parts) => parts.join('/') },
    fs: { existsSync: () => false }, c: { info: x => x, bright: x => x, dim: x => x, tip: x => x },
    DISPLAY_HOST: '127.0.0.1', VITE_PORT: 5173, SERVER_PORT: 0, HOST: '127.0.0.1',
    server: { close: callback => { events.push('http'); callback(listenerFailure ? Error('listener unconfirmed') : undefined); } },
    wss: { close: callback => { events.push('websocket'); callback(); }, clients: [] },
    startServerAfterStartup: async ({ startupFn, listenFn }) => { await startupFn(); await listenFn(); },
    runServerStartupBeforeListen: async () => {}, initializeDatabase() {}, ensureLocalUserWhenAuthDisabled() {}, configureWebPush() {},
    readModuleConfig: () => ({}),
    startLocalKnowledgeRuntime: async () => ({ stop: async () => { events.push('knowledge'); await knowledgeStop?.(); } }),
    listenWithPortFallback: async () => 5555,
    getOpenUrlSpawnCommand: () => ({ command: 'fixture', args: [] }),
    spawn: () => ({ on() {}, unref() {} }),
    setupProjectsWatcher: async () => { events.push('projects:start'); },
    projectsWatchers: [{ close: async () => { events.push('projects:close'); await watcherClose?.(); } }],
    projectUpdateScheduler: { dispose: () => { events.push('projects:dispose'); } },
    terminalSessions: { disposeAsync: () => { events.push('terminal'); return terminalDispose?.(); } },
    webSocketSends: {disposeAsync: () => sendDispose?.() ?? Promise.resolve()},
    webChatRequests: createWebChatRequestOwner(),
    webHttpRequests: {trackHandlers() {}, disposeAsync: () => httpDispose?.() ?? Promise.resolve()},
    disposeGatewayChatOperations: options => gatewayChatDispose?.(options) ?? Promise.resolve(),
    startMemoryScheduler: () => { events.push('memory:start'); },
    stopMemoryScheduler: () => { events.push('memory:stop'); },
    closeMemoryServices: () => { events.push('memory:close'); },
    startEnabledPluginServers: async () => { events.push('plugins:start'); await pluginStartup?.(); },
    stopAllPlugins: async () => { events.push('plugins:stop'); await pluginStop?.(); if (pluginFailure) throw Error('plugin exit unconfirmed'); },
    startPilotDeckConfigWatcher: async () => { events.push('config:start'); if (startupFailure) throw Error('config watcher failed'); },
    stopPilotDeckConfigWatcher: () => { events.push('config:stop'); },
    runtimeCoordination: { publishConfigurationState: () => { events.push('ready'); } },
    logUiServerCatch() {},
    importChrome: async () => ({ stopChromeHealthCheck() {}, shutdownGlobalChrome: async () => { events.push('chrome'); } }),
  });
  vm.runInContext(executable + '\nglobalThis.run = startServer;', context);
  await context.run();
  return { events, exits, processLike, context };
}

function barrier() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('W8 batch1 HTTP drain original Web shutdown waits handler settlement after listeners close', async () => {
  const held = barrier();
  let transportSettled = false, transportBoundary;
  const h = await harness({httpDispose: () => held.promise, gatewayChatDispose: options => {
    assert.ok(options?.beforeTransportClose, 'original entry point must supply outer-owner drain');
    transportBoundary = options.beforeTransportClose.then(() => {transportSettled = true;});
    return transportBoundary;
  }});
  h.processLike.emit('SIGTERM');
  await new Promise(setImmediate);
  assert.equal(h.events.includes('http'), true);
  assert.equal(h.events.includes('websocket'), true);
  assert.equal(h.events.includes('terminal'), false);
  assert.deepEqual(h.exits, []);
  assert.equal(transportSettled, false);
  held.resolve();
  await transportBoundary;
  assert.equal(transportSettled, true);
  await new Promise(setImmediate);
  assert.equal(h.events.includes('knowledge'), true);
  assert.deepEqual(h.exits, [0]);
});

test('W8 batch1 shutdown waits for plugin stop startup loop watcher and Knowledge in owner order', async () => {
  const startup = barrier(), stop = barrier(), watcher = barrier(), knowledge = barrier();
  const h = await harness({ pluginStartup: () => startup.promise, pluginStop: () => stop.promise,
    watcherClose: () => watcher.promise, knowledgeStop: () => knowledge.promise });
  const tick = () => new Promise(setImmediate);
  try {
    h.processLike.emit('SIGTERM'); h.processLike.emit('SIGINT');
    await tick();
    assert.equal(h.events.filter(x => x === 'plugins:stop').length, 1);
    assert.equal(h.events.includes('projects:close'), false); assert.deepEqual(h.exits, []);
    stop.resolve(); await tick();
    assert.equal(h.events.includes('projects:close'), false, 'startup loop must settle before watcher retirement');
    startup.resolve(); await tick();
    assert.equal(h.events.includes('projects:close'), true);
    assert.equal(h.events.includes('knowledge'), false);
    watcher.resolve(); await tick();
    assert.equal(h.context.projectsWatchers.length, 0); assert.deepEqual(h.exits, []);
    assert.equal(h.events.includes('knowledge'), true);
    knowledge.resolve(); await tick(); assert.deepEqual(h.exits, [0]);
  } finally { stop.resolve(); startup.resolve(); watcher.resolve(); knowledge.resolve(); await tick(); }
});

test('W8 batch1 rejected held watcher remains owned while later Knowledge cleanup completes', async () => {
  const watcher = barrier(); const refusal = Error('watcher retirement unconfirmed');
  const h = await harness({ watcherClose: async () => { await watcher.promise; throw refusal; } });
  h.processLike.emit('SIGTERM'); await new Promise(setImmediate);
  assert.equal(h.events.includes('knowledge'), false); assert.deepEqual(h.exits, []);
  watcher.resolve(); await new Promise(setImmediate);
  assert.equal(h.events.includes('knowledge'), true); assert.deepEqual(h.exits, []);
  assert.equal(h.processLike.exitCode, 1); assert.equal(h.context.projectsWatchers.length, 1);
  h.processLike.emit('SIGINT'); await new Promise(setImmediate);
  assert.equal(h.events.filter(x => x === 'projects:close').length, 1);
});

test('late startup failure drains plugins and watchers before Knowledge and exits failure', async () => {
  const { events, exits, context } = await harness({ startupFailure: true });
  assert.deepEqual(exits, [1]);
  for (const event of ['http', 'websocket', 'projects:dispose', 'projects:close', 'config:stop', 'memory:stop', 'memory:close', 'plugins:stop', 'knowledge']) {
    assert.equal(events.filter(value => value === event).length, 1, event);
  }
  assert.ok(events.indexOf('plugins:stop') < events.indexOf('knowledge'));
  assert.equal(events.includes('ready'), false);
  assert.equal(context.projectsWatchers.length, 0);
});

test('W8 batch1 original Web cleanup retains terminal kill refusal and still releases later resources', async () => {
  const registry = new TerminalSessionRegistry();
  const refusal = Error('original terminal retirement refused');
  let kills = 0;
  const pty = {kill: () => {kills++; throw refusal;}};
  registry.register('original-terminal', {pty, ws: {}});
  const h = await harness({terminalDispose: () => registry.disposeAsync()});
  h.processLike.emit('SIGTERM');
  await new Promise(setImmediate);
  assert.equal(h.processLike.exitCode, 1);
  assert.deepEqual(h.exits, []);
  assert.equal(registry.get('original-terminal').pty, pty);
  for (const resource of ['plugins:stop', 'projects:close', 'chrome', 'knowledge']) assert.equal(h.events.includes(resource), true);
  h.processLike.emit('SIGINT');
  await new Promise(setImmediate);
  assert.equal(kills, 1);
  assert.equal(h.events.filter(x => x === 'terminal').length, 1);
});

test('W8 batch1 original Web cleanup retains terminal exit wait before later resource cleanup and success', async () => {
  let exit;
  let kills = 0;
  const registry = new TerminalSessionRegistry();
  const pty = {kill: () => {kills++;}, onExit: callback => {exit = callback; return {dispose() {}};}};
  registry.register('held-terminal', {pty, ws: {}});
  const h = await harness({terminalDispose: () => registry.disposeAsync()});
  h.processLike.emit('SIGTERM');
  h.processLike.emit('SIGINT');
  await new Promise(setImmediate);
  assert.equal(kills, 1);
  assert.deepEqual(h.exits, []);
  assert.equal(h.events.includes('plugins:stop'), false);
  assert.equal(registry.get('held-terminal').pty, pty);
  exit({exitCode: 0});
  await new Promise(setImmediate);
  assert.equal(h.events.includes('knowledge'), true);
  assert.deepEqual(h.exits, [0]);
});

test('W8 batch1 original Web cleanup waits admitted socket send callbacks and preserves failure', async () => {
  for (const fail of [false, true]) {
    const owner = createWebSocketSendOwner();
    let callback;
    const socket = Object.assign(new EventEmitter(), {readyState: 1, bufferedAmount: 0,
      send(data, options, done) {callback = done;}, terminate() {}});
    owner.attach(socket);
    socket.send('original pending frame');
    const h = await harness({sendDispose: () => owner.disposeAsync()});
    h.processLike.emit('SIGTERM');
    await new Promise(setImmediate);
    assert.deepEqual(h.exits, []);
    assert.equal(h.events.includes('terminal'), false);
    assert.equal(socket.send('late'), false);
    callback(fail ? new Error('original send failure') : undefined);
    await new Promise(setImmediate);
    assert.equal(h.events.includes('knowledge'), true);
    assert.deepEqual(h.exits, fail ? [] : [0]);
    if (fail) assert.equal(h.processLike.exitCode, 1);
  }
});

test('failed plugin retirement still releases other resources and cannot report successful shutdown', async () => {
  const { events, exits, processLike } = await harness({ pluginFailure: true });
  processLike.emit('SIGTERM');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(exits, [], 'unconfirmed cleanup must retain the host instead of exiting successfully');
  assert.equal(processLike.exitCode, 1);
  assert.ok(events.includes('knowledge'));
  assert.ok(events.includes('projects:close'));
  processLike.emit('SIGINT');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(events.filter(value => value === 'plugins:stop').length, 1);
});

test('W8 batch1 admitted chat callback must settle before original Web shutdown succeeds', async () => {
  const held = barrier();
  let started = 0, completed = 0;
  const h = await harness();
  Object.assign(h.context, {
    connectedClients: new Set(),
    WebSocketWriter: class {send() {}},
    broadcastChatFrame() {}, normalizeSessionId: value => value,
    sessionWatchRegistry: {watch() {}, removeClient() {}},
    runChatViaGateway: async () => {started++; await held.promise; completed++;},
  });
  const chat = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleChatConnection').getText(parsed);
  vm.runInContext(chat + '\nglobalThis.chat = handleChatConnection;', h.context);
  const callbacks = new Map();
  const socket = {on(name, callback) {callbacks.set(name, callback);}};
  h.context.chat(socket, {user: {id: 'original-owner'}});
  const admitted = callbacks.get('message')(JSON.stringify({type: 'pilotdeck-command', command: 'held', options: {}}));
  assert.equal(started, 1);
  callbacks.get('close')(1001, 'original socket closed');
  assert.equal(h.context.connectedClients.size, 0);
  h.processLike.emit('SIGTERM');
  await new Promise(setImmediate);
  try {
    assert.deepEqual(h.exits, [], 'socket closure alone must not certify async chat completion');
    assert.equal(h.events.includes('knowledge'), false);
  } finally {held.resolve(); await admitted;}
  await new Promise(setImmediate);
  assert.equal(completed, 1);
  assert.deepEqual(h.exits, [0]);
});

test('W8 batch1 admitted chat retains original bridge generator finalization after terminal event', async () => {
  const held = barrier(), terminal = barrier();
  let submissions = 0, finalized = 0;
  const frames = [];
  const gateway = {async *submitTurn() {
    submissions++;
    try {
      yield {type: 'turn_completed', runId: 'original-drain-run', finishReason: 'completed', usage: {}};
      terminal.resolve();
      await held.promise;
    } finally {finalized++;}
  }};
  const h = await harness();
  Object.assign(h.context, {
    connectedClients: new Set(), WebSocketWriter: class {send() {}},
    broadcastChatFrame: frame => frames.push(frame), normalizeSessionId: value => value,
    sessionWatchRegistry: {watch() {}, removeClient() {}},
    runChatViaGateway: (command, options, writer, provider) => runChatViaGateway(command, options, writer, provider,
      {getGateway: async () => gateway}),
  });
  const chat = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleChatConnection').getText(parsed);
  vm.runInContext(chat + '\nglobalThis.chat = handleChatConnection;', h.context);
  const callbacks = new Map(), socket = {on(name, callback) {callbacks.set(name, callback);}};
  h.context.chat(socket, {user: {id: 'original-owner'}});
  const admitted = callbacks.get('message')(JSON.stringify({type: 'pilotdeck-command', command: 'held original stream',
    options: {sessionId: 'web:w8-chat-finalization', projectPath: process.env.TMPDIR, runId: 'original-drain-run'}}));
  await terminal.promise;
  assert.equal(frames.some(frame => frame.kind === 'complete'), true);
  h.processLike.emit('SIGTERM');
  await new Promise(setImmediate);
  try {
    assert.equal(finalized, 0);
    assert.deepEqual(h.exits, []);
    assert.equal(h.events.includes('knowledge'), false);
  } finally {held.resolve(); await admitted;}
  await new Promise(setImmediate);
  assert.equal(submissions, 1);
  assert.equal(finalized, 1);
  assert.deepEqual(h.exits, [0]);
});

test('W8 batch1 admitted chat releases all callbacks on handled failure and early return', async () => {
  const first = barrier(), second = barrier(), h = await harness();
  let calls = 0;
  Object.assign(h.context, {
    connectedClients: new Set(), WebSocketWriter: class {send() {}},
    broadcastChatFrame() {}, normalizeSessionId: value => value,
    sessionWatchRegistry: {watch() {}, removeClient() {}},
    runChatViaGateway: async () => {
      calls++;
      if (calls === 1) {await first.promise; throw new Error('original handled request failure');}
      await second.promise;
    },
  });
  const chat = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleChatConnection').getText(parsed);
  vm.runInContext(chat + '\nglobalThis.chat = handleChatConnection;', h.context);
  const callbacks = new Map(), socket = {on(name, callback) {callbacks.set(name, callback);}};
  h.context.chat(socket, {user: {id: 'original-owner'}});
  const command = JSON.stringify({type: 'pilotdeck-command', command: 'held', options: {}});
  const admitted = [callbacks.get('message')(command), callbacks.get('message')(command)];
  await callbacks.get('message')(JSON.stringify({type: 'ping'}));
  h.processLike.emit('SIGTERM');
  await new Promise(setImmediate);
  first.resolve();
  await admitted[0];
  await new Promise(setImmediate);
  try {assert.deepEqual(h.exits, []);} finally {second.resolve(); await admitted[1];}
  await new Promise(setImmediate);
  assert.equal(calls, 2);
  assert.deepEqual(h.exits, [0]);
});

test('W8 batch1 admitted chat cancellation refusal remains observed while listener close is held', async () => {
  const listener = barrier(), closing = barrier(), refusal = new Error('original Gateway cancellation refused');
  const h = await harness({gatewayChatDispose: () => Promise.reject(refusal)});
  h.context.server.close = callback => {closing.resolve(); listener.promise.then(() => callback());};
  h.processLike.emit('SIGTERM');
  await closing.promise;
  await new Promise(setImmediate);
  assert.deepEqual(h.exits, []);
  listener.resolve();
  await new Promise(setImmediate);
  assert.deepEqual(h.exits, []);
  assert.equal(h.processLike.exitCode, 1);
  assert.equal(h.events.includes('knowledge'), true);
  assert.equal(h.events.includes('plugins:stop'), true);
});

test('W8 batch1 admitted chat background queue check joins bridge shutdown and refuses dispatch after stop', async () => {
  const held = barrier(), started = barrier();
  const streamHeld = barrier(), streamStarted = barrier();
  let streamFinalized = 0;
  const runtime = await startGatewayServer({host: '127.0.0.1', port: 0, token: 'w8-local-chat-drain-fixture',
    gateway: {describeServer: () => ({}), disconnectInteraction: async () => ({preserveTurn: true}), async *submitTurn() {
      try {
        streamStarted.resolve();
        await streamHeld.promise;
        yield {type: 'turn_completed', runId: 'original-background-run', finishReason: 'completed', usage: {}};
      } finally {streamFinalized++;}
    }},
  });
  const client = new GatewayWsClient({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
  await client.connect();
  const active = runChatViaGateway('original active stream', {
    sessionId: 'web:w8-background-drain', projectPath: process.env.TMPDIR, runId: 'original-background-run',
  }, {send() {}}, 'pilotdeck', {getGateway: async () => ({submitTurn: input => client.stream('submit_turn', input)})});
  await streamStarted.promise;
  const state = {queueDispatchCheckPromise: null, active: false, queuePaused: false, inputQueue: []};
  let dispatches = 0;
  bridge.scheduleQueuedDispatchAfterActivityCheck(state, {send() {}}, 'pilotdeck', {
    getGateway: async () => ({getActiveTurnSnapshot: async () => {started.resolve(); await held.promise; return {active: false};}}),
    dispatch: async () => {dispatches++;},
  });
  await started.promise;
  let h;
  try {
    assert.equal(typeof bridge.disposeGatewayChatOperations, 'function', 'background dispatch needs an owned drain boundary');
    h = await harness({gatewayChatDispose: bridge.disposeGatewayChatOperations});
    h.processLike.emit('SIGTERM');
    let settled = false;
    const draining = bridge.disposeGatewayChatOperations();
    assert.equal(bridge.disposeGatewayChatOperations(), draining);
    draining.then(() => {settled = true;});
    await new Promise(setImmediate);
    assert.equal(settled, false);
    held.resolve();
    await state.queueDispatchCheckPromise;
    await new Promise(setImmediate);
    assert.equal(settled, false, 'original active stream still owns finalization');
    assert.deepEqual(h.exits, []);
    assert.equal(dispatches, 0, 'snapshot completing after stop must leave queued input for recovery');
    streamHeld.resolve();
    await active;
    await draining;
    await new Promise(setImmediate);
    assert.equal(streamFinalized, 1);
    assert.deepEqual(h.exits, [0]);
    await assert.rejects(runChatViaGateway('late', {}, {send() {}}, 'pilotdeck', {
      getGateway() {assert.fail('late operation must not connect to Gateway');},
    }), /shutting down/);
  } finally {
    held.resolve(); streamHeld.resolve(); await active; await state.queueDispatchCheckPromise;
    client.close(); await runtime.close();
  }
});

test('failed listener closure still attempts dependent resource retirement', async () => {
  const { events, exits, processLike } = await harness({ listenerFailure: true });
  processLike.emit('SIGTERM');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(exits, []);
  assert.equal(processLike.exitCode, 1);
  for (const event of ['plugins:stop', 'knowledge', 'projects:close', 'config:stop']) assert.ok(events.includes(event), event);
});

test('confirmed shutdown releases resources once and exits zero', async () => {
  const { events, exits, processLike } = await harness();
  processLike.emit('SIGTERM');
  processLike.emit('SIGINT');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(exits, [0]);
  assert.equal(events.filter(value => value === 'plugins:stop').length, 1);
  assert.equal(events.filter(value => value === 'knowledge').length, 1);
  assert.equal(events.filter(value => value === 'projects:close').length, 1);
});

for (const phase of ['between-plugins', 'queued']) test(`startup cancellation refuses new plugin starts ${phase}`, async () => {
  const controller = new AbortController();
  const started = [];
  let queued = 0;
  const context = vm.createContext({
    scanPlugins: () => [{ name: 'first', server: 'server.js' }, { name: 'second', server: 'server.js' }],
    getPluginsConfig: () => ({}), getPluginDir: name => name,
    withPluginRuntimeOperation: async (_name, operation) => {
      queued++;
      if (phase === 'queued') controller.abort();
      await operation();
    },
    startPluginServer: async name => { started.push(name); controller.abort(); }, console,
  });
  vm.runInContext(pluginStart + '\nglobalThis.run = startEnabledPluginServers;', context);
  await context.run({ signal: controller.signal });
  assert.deepEqual(started, phase === 'queued' ? [] : ['first']);
  assert.equal(queued, 1);
});
