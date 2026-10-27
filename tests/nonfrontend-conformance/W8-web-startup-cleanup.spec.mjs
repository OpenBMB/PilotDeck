import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const file = readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const source = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startServer').getText(parsed);
const executable = source.replace("await import('./utils/globalChrome.js')", 'await importChrome()');
const pluginFile = readFileSync(new URL('../../ui/server/utils/plugin-process-manager.js', import.meta.url), 'utf8');
const pluginParsed = ts.createSourceFile('plugins.js', pluginFile, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const pluginStart = pluginParsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startEnabledPluginServers').getText(pluginParsed).replace(/^export /, '');

async function harness({ startupFailure = false, pluginFailure = false, listenerFailure = false } = {}) {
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
    startLocalKnowledgeRuntime: async () => ({ stop: async () => { events.push('knowledge'); } }),
    listenWithPortFallback: async () => 5555,
    getOpenUrlSpawnCommand: () => ({ command: 'fixture', args: [] }),
    spawn: () => ({ on() {}, unref() {} }),
    setupProjectsWatcher: async () => { events.push('projects:start'); },
    projectsWatchers: [{ close: async () => { events.push('projects:close'); } }],
    projectUpdateScheduler: { dispose: () => { events.push('projects:dispose'); } },
    terminalSessions: { dispose: () => { events.push('terminal'); } },
    startMemoryScheduler: () => { events.push('memory:start'); },
    stopMemoryScheduler: () => { events.push('memory:stop'); },
    closeMemoryServices: () => { events.push('memory:close'); },
    startEnabledPluginServers: async () => { events.push('plugins:start'); },
    stopAllPlugins: async () => { events.push('plugins:stop'); if (pluginFailure) throw Error('plugin exit unconfirmed'); },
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
