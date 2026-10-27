import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { startLocalKnowledgeRuntime } from '../../src/composition/localKnowledgeRuntime.mjs';
import { runServerStartupBeforeListen, startServerAfterStartup } from '../../ui/server/services/server-startup.js';

const source = readFileSync('ui/server/index.js', 'utf8');
const ast = ts.createSourceFile('index.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startServer');
assert.ok(declaration);
const original = declaration.getText(ast);
async function until(predicate, message) {
  const deadline = Date.now() + 5000;
  while (!await predicate()) { assert.ok(Date.now() < deadline, message); await delay(10); }
}

async function fixture(t, scene) {
  const root = path.resolve('.w6-web-knowledge-process');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, 'owned-'));
  const started = path.join(directory, 'started.json');
  const terminated = path.join(directory, 'terminated');
  const release = path.join(directory, 'release');
  let pid;
  const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' } });
  const exits = []; const errors = []; const events = [];
  let releaseStage;
  const stageGate = new Promise(resolve => { releaseStage = resolve; });
  host.exit = code => { events.push('exit'); exits.push(code); };
  t.after(async () => {
    releaseStage();
    await writeFile(release, 'release');
    if (pid) {
      try { process.kill(pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
      await until(() => { try { process.kill(pid, 0); return false; } catch (error) { return error.code === 'ESRCH'; } }, 'owned child exits');
    }
    await rm(directory, { recursive: true, force: true });
    await rmdir(root).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; });
  });
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const python = path.join(directory, 'python.mjs');
  await writeFile(python, `#!${process.execPath}
import { createServer } from 'node:http';
import { access, writeFile } from 'node:fs/promises';
const server = createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (${JSON.stringify(scene)} === 'cancel') { res.statusCode = 503; res.end('{}'); return; }
  res.end(JSON.stringify(req.url === '/api/km/config' ? { api_protocol: 'knowledge-core/v1' } : { status: 'ready' }));
});
let stopping = false;
process.on('SIGTERM', async () => {
  if (stopping) return; stopping = true;
  await writeFile(${JSON.stringify(terminated)}, 'SIGTERM');
  const timer = setInterval(async () => {
    try { await access(${JSON.stringify(release)}); } catch { return; }
    clearInterval(timer); server.close();
  }, 10);
});
server.listen(Number(process.argv[process.argv.indexOf('--port') + 1]), '127.0.0.1', async () => {
  await writeFile(${JSON.stringify(started)}, JSON.stringify({ pid: process.pid, args: process.argv.slice(2) }));
});
`, { mode: 0o755 });
  const binding = { enabled: true, contract: 'knowledge-core/v1', endpoint: `http://127.0.0.1:${port}`,
    localRuntime: { python, dataDirectory: directory, startupTimeoutMs: 4000 } };
  const primary = new Error(`original Web ${scene} startup`);
  const cleanup = new Error('original knowledge stop cleanup');
  const startServer = runInNewContext(`${original}\n;startServer`, {
    process: host, AbortController, path, __dirname: directory, fs: { existsSync: () => false },
    console: { log() {}, error(...args) { errors.push(args); } },
    c: { info: value => value, warn: value => value, bright: value => value, dim: value => value, tip: value => value },
    DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1', PORT_FALLBACK_ATTEMPTS: 1,
    server: { close(callback) { callback(); } },
    wss: { clients: new Set(), close(callback) { callback(); } }, startServerAfterStartup, runServerStartupBeforeListen,
    async initializeDatabase() { events.push('database'); },
    async ensureLocalUserWhenAuthDisabled() { events.push('user'); },
    configureWebPush() { events.push('push'); }, readModuleConfig: () => ({ modules: { knowledge: binding } }),
    async startLocalKnowledgeRuntime(selected, options) {
      assert.equal(selected, binding);
      const runtime = await startLocalKnowledgeRuntime(selected, { ...options, env: { PATH: process.env.PATH }, log() {} });
      events.push('knowledge-ready');
      return { ...runtime, async stop() {
        events.push('knowledge-stop'); await runtime.stop(); events.push('knowledge-stopped');
        if (scene === 'cleanup' || scene.endsWith('-cleanup')) throw cleanup;
      } };
    },
    async listenWithPortFallback() {
      events.push('listen');
      if (scene.startsWith('cancel-listen') || scene === 'signal-error') {
        events.push('held-stage'); await stageGate;
        if (scene === 'signal-error') throw primary;
        return port;
      }
      if (!['watcher', 'cancel-watcher', 'cancel-config'].includes(scene)) throw primary;
      return port;
    },
    runtimeCoordination: { publishConfigurationState() { events.push('publish'); } },
    async setupProjectsWatcher() {
      events.push('watcher');
      if (scene === 'watcher') throw primary;
      if (scene === 'cancel-watcher') { events.push('held-stage'); await stageGate; }
    },
    startMemoryScheduler() { events.push('scheduler'); },
    async startEnabledPluginServers() { events.push('plugins'); },
    async startPilotDeckConfigWatcher() { events.push('config'); events.push('held-stage'); await stageGate; },
  });
  let settled = false;
  const result = startServer().then(value => { settled = true; return { value }; }, error => { settled = true; return { error }; });
  await until(async () => { try { pid = JSON.parse(await readFile(started, 'utf8')).pid; return true; } catch { return false; } }, 'native Web child starts');
  assert.deepEqual(JSON.parse(await readFile(started, 'utf8')).args.slice(0, 2), ['-m', 'knowledge_core.cli']);
  if (scene === 'cancel') { host.emit('SIGTERM'); host.emit('SIGINT'); }
  if (scene.startsWith('cancel-') || scene === 'signal-error') {
    await until(() => events.includes('held-stage'), 'Web startup reaches selected async stage');
    host.emit('SIGTERM'); host.emit('SIGINT'); releaseStage();
  }
  await until(async () => { try { await access(terminated); return true; } catch { return false; } }, 'native child receives TERM');
  assert.equal(settled, false);
  assert.deepEqual(exits, [], 'no exit before native child close');
  await access(path.join(directory, '.runtime-lock', 'owner.json'));
  process.kill(pid, 0);
  await assert.rejects(startLocalKnowledgeRuntime(binding, { log() {} }), /already managed/);
  await writeFile(release, 'release');
  const outcome = await result;
  await delay(20);
  assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
  await assert.rejects(access(path.join(directory, '.runtime-lock')), error => error.code === 'ENOENT');
  await access(path.join(directory, 'service.log'));
  assert.equal(outcome.error, undefined, 'startup failure is reported by original host without losing cleanup');
  const cancelled = scene.startsWith('cancel');
  const cleanupFailed = scene === 'cleanup' || scene.endsWith('-cleanup');
  assert.deepEqual(exits, [cancelled && !cleanupFailed ? 0 : 1], 'one definitive startup exit');
  if (!cancelled) assert.ok(errors.some(args => args.includes(primary)), 'original primary failure reported');
  if (cleanupFailed) assert.ok(errors.some(args => args.includes(cleanup)), 'original cleanup failure reported');
  assert.equal(host.listenerCount('SIGINT'), 0, 'startup SIGINT listener released');
  assert.equal(host.listenerCount('SIGTERM'), 0, 'startup SIGTERM listener released');
  if (scene !== 'cancel') assert.ok(events.indexOf('knowledge-stopped') < events.indexOf('exit'));
  if (scene.startsWith('cancel-listen')) assert.ok(!events.includes('watcher'), 'cancelled listen cannot start watchers');
  if (scene === 'cancel-watcher') assert.ok(!events.includes('scheduler'), 'cancelled watcher cannot start scheduler');
}

for (const scene of ['listen', 'watcher', 'cancel', 'cleanup', 'cancel-listen', 'cancel-watcher', 'cancel-config', 'cancel-listen-cleanup', 'signal-error']) {
  test(`original Web knowledge process ${scene} rollback has one drained exit and no startup listeners`, { timeout: 12000 }, async t => fixture(t, scene));
}

test('original Web cancellation during database startup never launches knowledge or listen', async () => {
  let finishDatabase;
  const gate = new Promise(resolve => { finishDatabase = resolve; });
  const host = Object.assign(new EventEmitter(), { env: {} });
  const exits = []; const calls = [];
  host.exit = code => exits.push(code);
  const startServer = runInNewContext(`${original}\n;startServer`, {
    process: host, AbortController, startServerAfterStartup, runServerStartupBeforeListen,
    async initializeDatabase() { calls.push('database'); await gate; },
    async ensureLocalUserWhenAuthDisabled() {}, configureWebPush() {},
    readModuleConfig: () => ({}),
    async startLocalKnowledgeRuntime() { calls.push('knowledge'); throw new Error('cancelled startup launched KM'); },
    console: { log() {}, error() {} },
  });
  const result = startServer();
  host.emit('SIGTERM'); host.emit('SIGINT');
  assert.deepEqual(exits, []);
  finishDatabase(); await result;
  assert.deepEqual(calls, ['database']);
  assert.deepEqual(exits, [0]);
  assert.equal(host.listenerCount('SIGINT'), 0);
  assert.equal(host.listenerCount('SIGTERM'), 0);
});

test('original Web successful startup transfers signals and coalesces graceful knowledge stop', async () => {
  const host = Object.assign(new EventEmitter(), { env: { PILOTDECK_SKIP_BROWSER_OPEN: '1' } });
  const exits = []; const events = [];
  let releaseStop;
  const gate = new Promise(resolve => { releaseStop = resolve; });
  host.exit = code => exits.push(code);
  const noop = () => {};
  const startServer = runInNewContext(`${original}\n;startServer`, {
    process: host, AbortController, path, __dirname: '/controlled', fs: { existsSync: () => false },
    console: { log() {}, error() {} }, logUiServerCatch: noop,
    c: { info: value => value, warn: value => value, bright: value => value, dim: value => value, tip: value => value },
    DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1', server: { close(callback) { callback(); } },
    wss: { clients: new Set(), close(callback) { callback(); } }, startServerAfterStartup, runServerStartupBeforeListen,
    initializeDatabase: noop, ensureLocalUserWhenAuthDisabled: noop, configureWebPush: noop,
    readModuleConfig: () => ({}),
    async startLocalKnowledgeRuntime() { return { async stop() { events.push('stop'); await gate; events.push('stopped'); } }; },
    async listenWithPortFallback() { return 19001; },
    runtimeCoordination: { publishConfigurationState: noop },
    setupProjectsWatcher: noop, startMemoryScheduler: noop, async startEnabledPluginServers() {}, startPilotDeckConfigWatcher: noop,
    terminalSessions: { dispose: noop }, stopMemoryScheduler: noop, closeMemoryServices: noop,
    stopPilotDeckConfigWatcher: noop, stopAllPlugins: noop,
  });
  await startServer();
  assert.equal(host.listenerCount('SIGINT'), 1);
  assert.equal(host.listenerCount('SIGTERM'), 1);
  host.emit('SIGINT'); host.emit('SIGTERM');
  await until(() => events.includes('stop'), 'graceful shutdown reaches knowledge stop');
  assert.deepEqual(exits, []);
  releaseStop();
  await until(() => exits.length > 0, 'graceful shutdown exits');
  assert.deepEqual(events, ['stop', 'stopped']);
  assert.deepEqual(exits, [0]);
});
