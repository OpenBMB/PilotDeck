import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {createProjectUpdateScheduler} from '../../ui/server/projectUpdateScheduler.js';

const source = readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('index.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
function declaration(name) {
  return parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(parsed);
}
function barrier() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}
const tick = () => new Promise(setImmediate);

async function heldScheduler() {
  const entered = barrier();
  const release = barrier();
  const publications = [];
  const scheduler = createProjectUpdateScheduler({debounceMs: 1,
    scan: async () => {entered.resolve(); await release.promise; return 'old snapshot';},
    publish: value => publications.push(value), onError: error => {throw error;}});
  scheduler.schedule('original');
  await entered.promise;
  return {scheduler, release, publications};
}

test('W7 review replacement awaits real old scheduler before closing and creating watchers', {timeout: 5000}, async () => {
  const old = await heldScheduler();
  const events = [];
  const context = vm.createContext({Promise, console, createProjectUpdateScheduler,
    projectUpdateScheduler: old.scheduler,
    projectsWatchers: [{close: async () => {events.push('old:close');}}],
    importChokidar: async () => ({default: {watch: () => {events.push('new:watch'); return new EventEmitter();}}}),
    fsPromises: {mkdir: async () => {}}, PROVIDER_WATCH_PATHS: [{provider: 'fixture', rootPath: '/fixture'}],
    WATCHER_DEBOUNCE_MS: 1, WATCHER_IGNORED_PATTERNS: [], connectedClients: [],
    clearProjectDirectoryCache() {}, getProjectsSnapshot: async () => ({}), broadcastProgress() {},
  });
  const executable = declaration('setupProjectsWatcher').replace("import('chokidar')", 'importChokidar()');
  vm.runInContext(executable + '\nglobalThis.run = setupProjectsWatcher;', context);
  const replacing = context.run();
  try {
    await tick();
    assert.deepEqual(events, []);
    assert.equal(context.projectUpdateScheduler, old.scheduler);
    old.scheduler.schedule('retired admission');
    old.release.resolve();
    await replacing;
    assert.deepEqual(events, ['old:close', 'new:watch']);
    assert.notEqual(context.projectUpdateScheduler, old.scheduler);
    assert.deepEqual(old.publications, []);
  } finally {
    old.release.resolve();
    await replacing;
    await context.projectUpdateScheduler.dispose();
  }
});

test('W7 review original shutdown joins real scheduler before watcher Knowledge and exit', {timeout: 5000}, async () => {
  const old = await heldScheduler();
  const events = [];
  const processLike = Object.assign(new EventEmitter(), {env: {}, exit: code => events.push(`exit:${code}`)});
  const context = vm.createContext({Promise, AbortController, AggregateError, console: {log() {}, error() {}}, process: processLike,
    __dirname: '/fixture', path: {join: (...parts) => parts.join('/')}, fs: {existsSync: () => false},
    c: {info: x => x, bright: x => x, dim: x => x, tip: x => x},
    DISPLAY_HOST: '127.0.0.1', VITE_PORT: 5173, SERVER_PORT: 0, HOST: '127.0.0.1',
    server: {close: callback => callback()}, wss: {clients: [], close: callback => callback()},
    startServerAfterStartup: async ({startupFn, listenFn}) => {await startupFn(); await listenFn();},
    runServerStartupBeforeListen: async () => {}, initializeDatabase() {}, ensureLocalUserWhenAuthDisabled() {}, configureWebPush() {},
    readModuleConfig: () => ({}), startLocalKnowledgeRuntime: async () => ({stop: async () => events.push('knowledge')}),
    listenWithPortFallback: async () => 5555, getOpenUrlSpawnCommand: () => ({command: 'fixture', args: []}),
    spawn: () => ({on() {}, unref() {}}), setupProjectsWatcher: async () => {},
    projectUpdateScheduler: old.scheduler, projectsWatchers: [{close: async () => events.push('watcher')}],
    terminalSessions: {dispose() {}}, startMemoryScheduler() {}, stopMemoryScheduler() {}, closeMemoryServices() {},
    startEnabledPluginServers: async () => {}, stopAllPlugins: async () => {},
    startPilotDeckConfigWatcher: async () => {}, stopPilotDeckConfigWatcher() {},
    runtimeCoordination: {publishConfigurationState() {}}, logUiServerCatch() {},
    importChrome: async () => ({stopChromeHealthCheck() {}, shutdownGlobalChrome: async () => {}}),
  });
  const executable = declaration('startServer').replace("import('./utils/globalChrome.js')", 'importChrome()');
  vm.runInContext(executable + '\nglobalThis.run = startServer;', context);
  await context.run();
  try {
    processLike.emit('SIGTERM');
    processLike.emit('SIGINT');
    await tick();
    assert.deepEqual(events, []);
    old.release.resolve();
    await tick();
    assert.deepEqual(events, ['watcher', 'knowledge', 'exit:0']);
    assert.deepEqual(old.publications, []);
    assert.equal(context.projectsWatchers.length, 0);
  } finally {
    old.release.resolve();
    await old.scheduler.dispose();
    await tick();
  }
});
