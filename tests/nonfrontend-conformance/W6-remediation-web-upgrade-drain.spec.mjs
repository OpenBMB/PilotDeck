import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter, once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { WebSocket, WebSocketServer } from 'ws';
import { runServerStartupBeforeListen, startServerAfterStartup } from '../../ui/server/services/server-startup.js';

const source = readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
const ast = ts.createSourceFile('index.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const original = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startServer').getText(ast);
function gate() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
const tick = () => new Promise(resolve => setImmediate(resolve));

for (const rollback of [false, true]) {
  test(`W6 Web ${rollback ? 'startup rollback' : 'shutdown'} closes native upgraded connections before dependent cleanup`, async () => {
    const watcher = gate(), releaseWatcher = gate(), socketClosing = gate(), exited = gate();
    const server = createServer(); const wss = new WebSocketServer({ server });
    const events = [], exits = []; let socket, client, closes = 0, wsCloses = 0;
    const primary = new Error('Original watcher startup failure');
    const close = server.close.bind(server), wsClose = wss.close.bind(wss);
    server.close = callback => { closes++; return close(callback); };
    wss.close = callback => { wsCloses++; return wsClose(callback); };
    wss.on('connection', ws => {
      socket = ws;
      const closeSocket = ws.close.bind(ws);
      ws.close = (...args) => { events.push('socket:closing'); socketClosing.resolve(); return closeSocket(...args); };
      ws.on('close', () => events.push('socket:closed'));
    });
    const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' },
      exit(code) { exits.push(code); events.push('exit'); exited.resolve(); } });
    const noop = () => {};
    const startServer = runInNewContext(`${original}\n;startServer`, {
      process: host, AbortController, path, __dirname: '/controlled', fs: { existsSync: () => false },
      console: { log() {}, error() {} }, logUiServerCatch: noop,
      c: { info: v => v, warn: v => v, bright: v => v, dim: v => v, tip: v => v },
      DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1', server, wss,
      startServerAfterStartup, runServerStartupBeforeListen,
      initializeDatabase: noop, ensureLocalUserWhenAuthDisabled: noop, configureWebPush: noop, readModuleConfig: () => ({}),
      async startLocalKnowledgeRuntime() { return { async stop() { events.push('knowledge:stop'); } }; },
      async listenWithPortFallback() { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); return server.address().port; },
      runtimeCoordination: { publishConfigurationState: noop },
      async setupProjectsWatcher() { watcher.resolve(); if (rollback) { await releaseWatcher.promise; throw primary; } },
      startMemoryScheduler: noop, async startEnabledPluginServers() {}, startPilotDeckConfigWatcher: noop,
      terminalSessions: { dispose() { events.push('terminal:dispose'); } }, stopMemoryScheduler: noop,
      closeMemoryServices: noop, stopPilotDeckConfigWatcher: noop, stopAllPlugins: noop,
    });
    const starting = startServer();
    try {
      await watcher.promise; if (!rollback) await starting;
      client = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws`); await once(client, 'open');
      client._socket.pause();
      if (rollback) releaseWatcher.resolve(); else { host.emit('SIGTERM'); host.emit('SIGINT'); }
      for (let i = 0; i < 5; i++) await tick();
      assert.equal(closes, 1);
      assert.equal(wsCloses, 1, 'Original WebSocket server close must be requested');
      assert.equal(socket.readyState, WebSocket.CLOSING, 'Original upgraded socket must receive a close request');
      assert.equal(server.listening, false); assert.equal(wss.listenerCount('connection'), 1);
      assert.deepEqual(exits, []); assert.equal(events.includes('knowledge:stop'), false);
      assert.equal(events.includes('terminal:dispose'), false);
      await socketClosing.promise;
      const closed = once(client, 'close'); client._socket.resume();
      const [code] = await closed; assert.equal(code, 1001);
      await exited.promise; await starting;
      assert.deepEqual(exits, [rollback ? 1 : 0]); assert.equal(wss.clients.size, 0);
      assert.ok(events.indexOf('socket:closed') < events.indexOf('knowledge:stop'));
      assert.ok(events.indexOf('knowledge:stop') < events.indexOf('exit'));
      assert.equal(closes, 1); assert.equal(wsCloses, 1);
    } finally {
      releaseWatcher.resolve(); client?.terminate(); socket?.terminate();
      await starting; host.removeAllListeners();
      await new Promise(resolve => wsClose(() => resolve()));
      await new Promise(resolve => close(() => resolve()));
    }
  });
}

for (const both of [false, true]) {
  test(`W6 Web listener ${both ? 'combined' : 'WebSocket'} close refusal retains exact failures and blocks dependency release`, async () => {
    const httpError = new Error('Original HTTP close refusal'), wsError = new Error('Original WebSocket close refusal');
    const logs = [], exits = []; let closes = 0, wsCloses = 0, stops = 0, socketCloses = 0;
    const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' }, exit(code) { exits.push(code); } });
    const noop = () => {};
    const startServer = runInNewContext(`${original}\n;startServer`, {
      process: host, AbortController, path, __dirname: '/controlled', fs: { existsSync: () => false },
      console: { log() {}, error() {} }, logUiServerCatch(...args) { logs.push(args); },
      c: { info: v => v, warn: v => v, bright: v => v, dim: v => v, tip: v => v },
      DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1',
      server: { close(callback) { closes++; callback(both ? httpError : undefined); } },
      wss: { clients: new Set([{ close(code) { assert.equal(code, 1001); socketCloses++; } }]),
        close(callback) { wsCloses++; callback(wsError); } },
      startServerAfterStartup, runServerStartupBeforeListen,
      initializeDatabase: noop, ensureLocalUserWhenAuthDisabled: noop, configureWebPush: noop, readModuleConfig: () => ({}),
      async startLocalKnowledgeRuntime() { return { async stop() { stops++; } }; },
      async listenWithPortFallback() { return 19001; }, runtimeCoordination: { publishConfigurationState: noop },
      setupProjectsWatcher: noop, startMemoryScheduler: noop, async startEnabledPluginServers() {}, startPilotDeckConfigWatcher: noop,
      terminalSessions: { dispose() { stops++; } }, stopMemoryScheduler: noop, closeMemoryServices: noop,
      stopPilotDeckConfigWatcher: noop, stopAllPlugins: noop,
    });
    try {
      await startServer(); host.emit('SIGTERM'); host.emit('SIGINT');
      for (let i = 0; i < 5; i++) await tick();
      assert.deepEqual({ closes, wsCloses, socketCloses, stops }, { closes: 1, wsCloses: 1, socketCloses: 1, stops: 0 });
      assert.deepEqual(exits, []); assert.equal(logs.length, 2);
      assert.equal(logs[0][1], logs[1][1]);
      if (both) assert.deepEqual(Array.from(logs[0][1].errors), [httpError, wsError]);
      else assert.equal(logs[0][1], wsError);
    } finally { host.removeAllListeners(); }
  });
}
