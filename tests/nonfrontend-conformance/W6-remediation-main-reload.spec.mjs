import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

for (const phase of ['committed', 'boot-failure']) for (const kind of ['cron', 'proxy']) for (const scenario of ['success', 'reload-reject', 'unsubscribe-reject', 'both-release-reject']) test(`server main retires reload subscription and drains admitted reload before dependent shutdown (${phase}, ${kind}, ${scenario})`, async () => {
  const events = []; let listener; let shutdown; let releaseReload; let finishMain; let disposeAfterBoot;
  const unsubscribeFailure = new Error('original unsubscribe'); const shutdownFailure = new Error('original shutdown');
  const reloadGate = new Promise(resolve => { releaseReload = resolve; });
  const mainGate = new Promise(resolve => { finishMain = resolve; });
  const process = Object.assign(new EventEmitter(), { argv: [], env: { PILOTDECK_KM_MANAGED_BY_WEB: '1' }, cwd: () => '/controlled-project' });
  const source = ts.transpileModule(readFileSync('src/cli/pilotdeck.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import .*?;\n/gms, '').replace('await installGlobalProxy();', '')
    .replace('await new Promise(() => undefined);', 'await waitForShutdown();')
    .replace(/main\(\)\.catch\([\s\S]*$/, '');
  const config = { model: {}, agent: {}, modules: {} };
  const notification = { changedPaths: [`${kind}.enabled`], nextSnapshot: { config } };
  const reload = async () => { events.push('reload-start'); await reloadGate; events.push('reload-end'); if (scenario === 'reload-reject') throw new Error('original reload'); return {}; };
  const main = runInNewContext(`${source}\n;main`, {
    process, resolve: value => value, console: { log() {}, error() {}, warn() {} }, logCaughtError() {}, AbortController,
    loadPilotConfig: () => ({ config }), resolvePilotHome: () => '/controlled-home',
    createTelemetryCollector: () => ({}), RuntimeEntityStore: class {}, RuntimeObservation: class {},
    createProjectSessionDataPlane: () => ({}), createProjectSessionTranscriptReader: () => ({}),
    ProjectAutomationBundle: class {
      getInitialGatewayOptions() { return {}; } attach() {}
      reload = reload;
    },
    reinstallGlobalProxy: reload,
    createLocalGateway: () => ({ gateway: {}, ready: Promise.resolve(), bindServer() {}, getPublicApprovals: () => ({}),
      configStore: { subscribe(callback) { listener = callback; return () => { events.push('unsubscribe'); listener(notification); if (scenario.includes('reject') && scenario !== 'reload-reject') throw unsubscribeFailure; }; } },
      async dispose() { events.push('gateway'); if (scenario === 'both-release-reject') throw shutdownFailure; } }),
    PilotDeckServerBootstrapBundle: class {
      constructor(options) { disposeAfterBoot = options.disposeGateway; }
      async run(operation) { return operation(); } async startAutomation() {} commit() {}
    },
    ChannelAdapterBundle: class { async createStartupAdapters() { return {}; } },
    startPilotDeckServer: async () => { if (phase === 'boot-failure') throw new Error('controlled server boot'); return { url: 'local', wsUrl: 'local' }; },
    PilotDeckServerShutdownBundle: class { async stop() { events.push('shutdown'); if (scenario === 'both-release-reject') throw shutdownFailure; } },
    createShutdownAndExit(stop) { shutdown = stop; return stop; },
    waitForShutdown: () => mainGate,
  });
  const running = main(['server']); running.catch(() => {});
  if (phase === 'boot-failure') {
    await assert.rejects(running, /controlled server boot/);
    shutdown = disposeAfterBoot;
  } else for (let i = 0; i < 20 && !shutdown; i++) await Promise.resolve();
  assert.equal(typeof shutdown, 'function');
  listener(notification);
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(events, ['reload-start']);
  const stopped = shutdown(); let settled = false; stopped.then(() => { settled = true; }, () => { settled = true; });
  listener(notification);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ['reload-start', 'unsubscribe']);
  assert.equal(settled, false, 'shutdown must wait for original pending reload');
  releaseReload();
  if (scenario === 'unsubscribe-reject') await assert.rejects(stopped, error => error === unsubscribeFailure);
  else if (scenario === 'both-release-reject') await assert.rejects(stopped, error => {
    assert.equal(error.cause, unsubscribeFailure); assert.deepEqual(Array.from(error.errors), [unsubscribeFailure, shutdownFailure]); return true;
  });
  else await stopped;
  assert.deepEqual(events, ['reload-start', 'unsubscribe', 'reload-end', phase === 'boot-failure' ? 'gateway' : 'shutdown']);
  listener(notification); await Promise.resolve(); await Promise.resolve();
  assert.equal(events.filter(event => event === 'reload-start').length, 1);
  if (phase === 'committed') { finishMain(); await running; }
});
