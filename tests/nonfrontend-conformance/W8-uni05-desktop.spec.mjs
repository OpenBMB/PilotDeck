import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const root = process.env.W8_UNI_ARTIFACT;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
const source = fs.readFileSync(new URL('../../apps/desktop/src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
function declaration(name) {
  const node = ast.statements.find(node => node.name?.text === name);
  assert.ok(node, `original declaration ${name}`); return node.getText(ast);
}
const compile = code => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('original RuntimeManager admits IPC only from its live Web child', { timeout: 15000 }, async () => {
  let child, failure;
  const calls = [], statuses = [];
  const context = vm.createContext({ fs, path, process, os,
    app: { setAppLogsPath() {}, getPath: () => root, getVersion: () => 'test' },
    publishRuntimeStatus: status => statuses.push(status), ensurePilotHome: () => ({ pilotHome: process.env.PILOT_HOME }),
    findFreePort: async value => value, resolveBundledGitPaths: () => undefined,
    resolvePlaywrightBrowsersPath: () => root, readBuildMetadata: () => ({}),
    withRuntimeCommandPath: env => env, PROCESS_LAUNCH_CWD: root, DEFAULT_UPDATE_REPOSITORY: 'test',
    waitForPortOrProcessExit: async () => { await once(child, 'message'); }, isQuitting: false,
    logDesktopCatch() {}, Error, WeakSet,
  });
  vm.runInContext(compile(`${declaration('RuntimeManager')}\nglobalThis.RuntimeManager = RuntimeManager;`), context);
  const manager = new context.RuntimeManager(root, process.execPath);
  manager.serverCommand = () => [];
  manager.spawnRuntime = () => {
    child = fork(new URL('./W8-uni05-ipc-worker.mjs', import.meta.url), [], { execArgv: ['--import', 'tsx'], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    child.stderr.on('data', chunk => fs.appendFileSync(path.join(root, 'ipc-child-stderr.log'), chunk));
    return child;
  };
  manager.startGateway = async () => { calls.push('start'); };
  manager.stopGateway = async () => { calls.push('stop'); };
  manager.reportGatewayError = error => { throw error; };
  async function send(command, state) {
    const received = once(child, 'message'); child.send({ command, state }); await received;
    await new Promise(setImmediate);
  }
  try {
    await manager.start();
    await send('configuration', 'ready'); assert.deepEqual(calls, ['start']);
    await send('configuration', 'ready'); assert.deepEqual(calls, ['start'], 'unchanged ready is not another startup');
    await send('retry'); assert.deepEqual(calls, ['start', 'stop', 'start']);
    calls.length = 0;
    const originalConfiguration = manager.configurationState;
    manager.stopping = true;
    await send('configuration', 'invalid');
    assert.equal(manager.configurationState, originalConfiguration, 'stopping owner must reject late configuration');
    await send('retry'); assert.deepEqual(calls, []);
    manager.stopping = false; manager.serverProcess = { replacement: true };
    await send('configuration', 'missing'); await send('retry');
    assert.equal(manager.configurationState, originalConfiguration, 'retired child must not mutate current configuration');
    assert.deepEqual(calls, []);
  } catch (error) { failure = error; throw error; }
  finally {
    if (child?.connected) { const exited = once(child, 'exit'); child.send({ command: 'close' }); await exited; }
    manager.logStream?.end();
    fs.writeFileSync(path.join(root, 'ipc-receipt.json'), JSON.stringify({ calls, statuses, failure: failure?.stack,
      nativeForkIPC: true, originalProducer: true, originalMainClass: true, controlledLaunchFactories: true, installedElectron: false }, null, 2));
  }
});

test('concurrent runtime retry joins one original stop and replacement action', async () => {
  const stop = deferred(); let stops = 0, starts = 0, loads = 0;
  const context = vm.createContext({ isQuitting: false, runtimeStartPromise: null,
    runtimeRetryPromise: null, runtime: { async stop() { stops++; await stop.promise; } },
    mainWindow: { isDestroyed: () => false, async loadURL() { loads++; } },
    renderLoadingHtml: () => '', readAppearance: () => ({}), encodeURIComponent,
    logDesktopCatch() {}, async startRuntimeAndLoad() { starts++; },
  });
  vm.runInContext(compile(`${declaration('retryRuntime')}\nglobalThis.retryRuntime = retryRuntime;`), context);
  const first = context.retryRuntime(), second = context.retryRuntime();
  assert.equal(first, second, 'concurrent callers retain the original retry operation Promise');
  await new Promise(setImmediate);
  try { assert.equal(stops, 1, 'one logical concurrent retry must stop original owner once'); }
  finally { stop.resolve(); await Promise.allSettled([first, second]); }
  assert.equal(starts, 1); assert.equal(loads, 1);
  assert.equal(context.runtimeRetryPromise, null);
  fs.writeFileSync(path.join(root, 'retry-receipt.json'), JSON.stringify({ stops, starts, loads, originalRetryFunction: true }, null, 2));
});

test('failed original stop retains owner and allows one later retry', async () => {
  let stops = 0, starts = 0;
  const owner = { async stop() { if (++stops === 1) throw Error('Controlled stop refusal'); } };
  const context = vm.createContext({ isQuitting: false, runtimeStartPromise: null, runtimeRetryPromise: null,
    runtime: owner, mainWindow: { isDestroyed: () => false, async loadURL() {} },
    renderLoadingHtml: () => '', readAppearance: () => ({}), encodeURIComponent, logDesktopCatch() {},
    async startRuntimeAndLoad() { starts++; },
  });
  vm.runInContext(compile(`${declaration('retryRuntime')}\nglobalThis.retryRuntime = retryRuntime;`), context);
  const first = context.retryRuntime(); assert.equal(context.retryRuntime(), first);
  await assert.rejects(first, /Controlled stop refusal/);
  assert.equal(context.runtime, owner); assert.equal(starts, 0); assert.equal(context.runtimeRetryPromise, null);
  await context.retryRuntime(); assert.equal(stops, 2); assert.equal(starts, 1);
});
