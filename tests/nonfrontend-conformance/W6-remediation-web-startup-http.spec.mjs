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
function gate() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
const tick = () => new Promise(resolve => setImmediate(resolve));

for (const canceled of [false, true]) {
  test(`W6 Web startup ${canceled ? 'cancellation' : 'failure'} drains original HTTP response before knowledge stop and exit`, async () => {
    const watcher = gate(), releaseWatcher = gate(), entered = gate();
    const events = [], exits = [], errors = [];
    let response, request, body, closes = 0;
    const primary = new Error('Original watcher startup failure');
    const server = createServer((_req, res) => {
      response = res; res.writeHead(200); res.write('original-'); entered.resolve();
    });
    const close = server.close.bind(server);
    server.close = callback => { closes++; events.push('http:close'); return close(callback); };
    const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' },
      exit(code) { events.push('exit'); exits.push(code); } });
    const noop = () => {};
    const startServer = runInNewContext(`${original}\n;startServer`, {
      process: host, AbortController, path, __dirname: '/controlled', fs: { existsSync: () => false },
      console: { log() {}, error(...args) { errors.push(args); } },
      c: { info: v => v, warn: v => v, bright: v => v, dim: v => v, tip: v => v },
      DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1', server,
      wss: { clients: new Set(), close(callback) { callback(); } }, startServerAfterStartup, runServerStartupBeforeListen,
      initializeDatabase: noop, ensureLocalUserWhenAuthDisabled: noop, configureWebPush: noop,
      readModuleConfig: () => ({}),
      async startLocalKnowledgeRuntime() { return { async stop() { events.push('knowledge:stop'); } }; },
      async listenWithPortFallback() { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); return server.address().port; },
      runtimeCoordination: { publishConfigurationState: noop },
      async setupProjectsWatcher() { watcher.resolve(); await releaseWatcher.promise; if (!canceled) throw primary; },
      startMemoryScheduler: noop, async startEnabledPluginServers() {}, startPilotDeckConfigWatcher: noop,
    });
    const starting = startServer();
    try {
      await watcher.promise;
      body = new Promise((resolve, reject) => {
        request = get(`http://127.0.0.1:${server.address().port}/original`, { agent: false }, res => {
          const chunks = []; res.on('data', chunk => chunks.push(chunk));
          res.on('end', () => resolve(Buffer.concat(chunks).toString())); res.on('error', reject);
        }); request.on('error', reject);
      }); void body.catch(() => {});
      await entered.promise;
      if (canceled) { host.emit('SIGTERM'); host.emit('SIGINT'); }
      releaseWatcher.resolve();
      for (let i = 0; i < 5; i++) await tick();
      assert.equal(closes, 1, 'Startup rollback must close the acquired original HTTP listener');
      assert.equal(server.listening, false);
      assert.deepEqual(exits, []); assert.equal(events.includes('knowledge:stop'), false);
      response.end('complete'); assert.equal(await body, 'original-complete');
      await starting;
      assert.deepEqual(exits, [canceled ? 0 : 1]);
      assert.ok(events.indexOf('http:close') < events.indexOf('knowledge:stop'));
      assert.ok(events.indexOf('knowledge:stop') < events.indexOf('exit'));
      if (!canceled) assert.ok(errors.some(args => args.includes(primary)));
      assert.equal(host.listenerCount('SIGTERM'), 0); assert.equal(host.listenerCount('SIGINT'), 0);
    } finally {
      releaseWatcher.resolve(); response?.end(); request?.destroy();
      server.closeAllConnections(); await new Promise(resolve => close(() => resolve()));
      await body?.catch(() => {}); await starting; host.removeAllListeners();
    }
  });
}

test('W6 Web startup HTTP close refusal retains primary and cleanup errors without releasing dependencies', async () => {
  const primary = new Error('Original watcher failed'); const cleanup = new Error('Original HTTP close refused');
  const errors = [], exits = []; let closes = 0, stops = 0;
  const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' }, exit(code) { exits.push(code); } });
  const noop = () => {};
  const startServer = runInNewContext(`${original}\n;startServer`, {
    process: host, AbortController, path, __dirname: '/controlled', fs: { existsSync: () => false },
    console: { log() {}, error(...args) { errors.push(args); } },
    c: { info: v => v, warn: v => v, bright: v => v, dim: v => v, tip: v => v },
    DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1',
    server: { close(callback) { closes++; callback(cleanup); } },
    wss: { clients: new Set(), close(callback) { callback(); } }, startServerAfterStartup, runServerStartupBeforeListen,
    initializeDatabase: noop, ensureLocalUserWhenAuthDisabled: noop, configureWebPush: noop, readModuleConfig: () => ({}),
    async startLocalKnowledgeRuntime() { return { async stop() { stops++; } }; },
    async listenWithPortFallback() { return 19001; }, runtimeCoordination: { publishConfigurationState: noop },
    async setupProjectsWatcher() { throw primary; },
  });
  try {
    await startServer(); assert.equal(closes, 1); assert.equal(stops, 0); assert.deepEqual(exits, []);
    assert.ok(errors.some(args => args.includes(primary))); assert.ok(errors.some(args => args.includes(cleanup)));
    assert.equal(host.listenerCount('SIGTERM'), 0); assert.equal(host.listenerCount('SIGINT'), 0);
  } finally { host.removeAllListeners(); }
});
