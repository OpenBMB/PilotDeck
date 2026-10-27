import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, get } from 'node:http';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { runServerStartupBeforeListen, startServerAfterStartup } from '../../ui/server/services/server-startup.js';

const source = readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
const ast = ts.createSourceFile('index.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const original = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startServer').getText(ast);
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

test('W6 Web shutdown seals native HTTP admission and waits original response before dependent cleanup and exit', async () => {
  const entered = deferred(); const finished = deferred(); let response; let closes = 0;
  const events = []; const exits = [];
  const server = createServer((_request, res) => {
    response = res; res.writeHead(200, { 'content-type': 'text/plain' }); res.write('original-');
    res.on('finish', () => { events.push('response:finish'); finished.resolve(); }); entered.resolve();
  });
  const close = server.close.bind(server);
  server.close = callback => { closes++; events.push('http:seal'); return close(callback); };
  const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' },
    exit(code) { events.push('exit'); exits.push(code); } });
  const noop = () => {};
  const startServer = runInNewContext(`${original}\n;startServer`, {
    process: host, AbortController, path, __dirname: '/controlled', fs: { existsSync: () => false },
    console: { log() {}, error() {} }, logUiServerCatch: noop,
    c: { info: value => value, warn: value => value, bright: value => value, dim: value => value, tip: value => value },
    DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1', server,
    wss: { clients: new Set(), close(callback) { callback(); } }, startServerAfterStartup, runServerStartupBeforeListen,
    initializeDatabase: noop, ensureLocalUserWhenAuthDisabled: noop, configureWebPush: noop,
    readModuleConfig: () => ({}),
    async startLocalKnowledgeRuntime() { return { async stop() { events.push('knowledge:stop'); } }; },
    async listenWithPortFallback() { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); return server.address().port; },
    runtimeCoordination: { publishConfigurationState: noop },
    setupProjectsWatcher: noop, startMemoryScheduler: noop, async startEnabledPluginServers() {}, startPilotDeckConfigWatcher: noop,
    terminalSessions: { dispose() { events.push('terminal:dispose'); } }, stopMemoryScheduler: noop, closeMemoryServices: noop,
    stopPilotDeckConfigWatcher: noop, stopAllPlugins: noop,
  });
  let request; let body;
  try {
    await startServer();
    const port = server.address().port;
    body = new Promise((resolve, reject) => {
      request = get(`http://127.0.0.1:${port}/held`, { agent: false }, res => {
        const chunks = []; res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString())); res.on('error', reject);
      }); request.on('error', reject);
    });
    void body.catch(() => {});
    await entered.promise;
    host.emit('SIGINT'); host.emit('SIGTERM');
    for (let i = 0; i < 5; i++) await tick();
    assert.equal(closes, 1);
    assert.equal(server.listening, false);
    assert.equal(events.includes('terminal:dispose'), false);
    assert.equal(events.includes('knowledge:stop'), false);
    assert.equal(exits.length, 0);
    response.end('complete'); await finished.promise;
    assert.equal(await body, 'original-complete');
    for (let i = 0; i < 20 && !exits.length; i++) await tick();
    assert.deepEqual(exits, [0]);
    assert.ok(events.indexOf('response:finish') < events.indexOf('terminal:dispose'));
    assert.ok(events.indexOf('terminal:dispose') < events.indexOf('knowledge:stop'));
    assert.equal(closes, 1);
  } finally {
    response?.end(); request?.destroy();
    server.closeAllConnections(); await new Promise(resolve => close(() => resolve()));
    await body?.catch(() => {});
    host.removeAllListeners();
  }
});

test('W6 Web HTTP close refusal retains original error and never reports cleanup or exit success', async () => {
  const originalError = new Error('original HTTP close refusal');
  const exits = []; const logs = []; let closes = 0; let cleanup = 0;
  const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' }, exit(code) { exits.push(code); } });
  const noop = () => {};
  const startServer = runInNewContext(`${original}\n;startServer`, {
    process: host, AbortController, path, __dirname: '/controlled', fs: { existsSync: () => false },
    console: { log() {}, error() {} }, logUiServerCatch(...args) { logs.push(args); },
    c: { info: value => value, warn: value => value, bright: value => value, dim: value => value, tip: value => value },
    DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1',
    server: { close(callback) { closes++; callback(originalError); } },
    wss: { clients: new Set(), close(callback) { callback(); } }, startServerAfterStartup, runServerStartupBeforeListen,
    initializeDatabase: noop, ensureLocalUserWhenAuthDisabled: noop, configureWebPush: noop,
    readModuleConfig: () => ({}),
    async startLocalKnowledgeRuntime() { return { async stop() { cleanup++; } }; },
    async listenWithPortFallback() { return 19001; }, runtimeCoordination: { publishConfigurationState: noop },
    setupProjectsWatcher: noop, startMemoryScheduler: noop, async startEnabledPluginServers() {}, startPilotDeckConfigWatcher: noop,
    terminalSessions: { dispose() { cleanup++; } }, stopMemoryScheduler: noop, closeMemoryServices: noop,
    stopPilotDeckConfigWatcher: noop, stopAllPlugins: noop,
  });
  try {
    await startServer(); host.emit('SIGINT'); host.emit('SIGTERM');
    for (let i = 0; i < 5; i++) await tick();
    assert.equal(closes, 1); assert.equal(cleanup, 0); assert.deepEqual(exits, []);
    assert.equal(logs.length, 2); assert.ok(logs.every(args => args[1] === originalError));
  } finally { host.removeAllListeners(); }
});
