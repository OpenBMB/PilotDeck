import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once, EventEmitter} from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import {startCronDaemonDetached} from '../../ui/server/services/cron-daemon-startup.js';
import {sendCronDaemonRequest} from '../../ui/server/services/cron-daemon-owner.js';
import {bindModuleRequestAbort, moduleUpstreamSignal} from '../../ui/server/module-request-abort.js';
import {commandEnabled, normalizeMenuState, desktopCommands} from '../../apps/desktop/src/desktopCommands.ts';

const root = process.env.W8_ARTIFACT_ROOT;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
const gate = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};
const tick = () => new Promise(resolve => setImmediate(resolve));
const save = (name, value) => fs.writeFileSync(path.join(root, name + '.json'), JSON.stringify(value, null, 2));

test('W8 residual cron real child inherits log once and EOF settles original IPC', {timeout: 10000}, async t => {
  const directory = fs.mkdtempSync('/tmp/w8-cron-');
  process.env.PILOTDECK_CONFIG_DIR = directory;
  const socket = path.join(directory, 'cron-daemon.sock');
  const log = path.join(root, 'daemon.log');
  let fd;
  const childSource = `const net=require('node:net');const s=net.createServer(c=>c.once('data',b=>{const q=JSON.parse(b.toString());if(q.type==='ping')c.end(JSON.stringify({ok:true,data:{type:'pong'}})+String.fromCharCode(10));else if(q.type==='eof')c.end('{');else c.end(JSON.stringify({ok:true})+String.fromCharCode(10),()=>s.close());}));s.listen(process.argv[1],()=>console.log('READY'));`;
  let child;
  t.after(() => {if (child && child.exitCode === null) child.kill();});
  try {
    child = startCronDaemonDetached({buildCronDaemonSpawnCommandFn: () => ({command: process.execPath, args: ['-e', childSource, socket]}),
      openLogFdFn: () => ({fd: fd = fs.openSync(log, 'a'), logPath: log}),
      spawnFn: (...args) => spawn(...args)});
    child.ref();
    const exited = once(child, 'exit');
    assert.throws(() => fs.fstatSync(fd), error => error.code === 'EBADF');
    const deadline = Date.now() + 3000;
    while (!fs.readFileSync(log, 'utf8').includes('READY')) {
      assert(Date.now() < deadline, 'Controlled daemon did not become ready');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.deepEqual(await sendCronDaemonRequest({type: 'ping'}), {ok: true, data: {type: 'pong'}});
    const before = performance.now();
    await assert.rejects(sendCronDaemonRequest({type: 'eof'}), /closed before a complete response/);
    const eofMs = performance.now() - before;
    assert.deepEqual(await sendCronDaemonRequest({type: 'shutdown'}), {ok: true});
    const [exit, signal] = await exited;
    assert.equal(exit, 0); assert.equal(signal, null);
    assert.equal(fs.readFileSync(log, 'utf8').trim(), 'READY');
    save('cron', {pid: child.pid, exit, signal, eofMs, parentFdClosed: true, realSocket: true,
      boundary: 'Original Web launcher/IPC client with controlled Node peer, not native cron scheduler or Windows'});
  } finally {
    if (child && child.exitCode === null) {child.kill(); await once(child, 'exit');}
    fs.rmSync(directory, {recursive: true, force: true});
  }
});

test('W8 residual real HTTP disconnect normal finish and timeout retain separate cancellation owners', {timeout: 10000}, async () => {
  const rows = [];
  for (const mode of ['disconnect', 'normal', 'timeout']) {
    const admitted = gate(), settled = gate();
    const server = http.createServer(async (req, res) => {
      const original = bindModuleRequestAbort(req, res);
      const upstream = moduleUpstreamSignal(original, mode === 'timeout' ? 30 : undefined);
      admitted.resolve();
      if (mode === 'normal') res.end('ok');
      else await new Promise(resolve => upstream.addEventListener('abort', resolve, {once: true}));
      if (mode === 'timeout') res.end('timeout');
      await tick();
      rows.push({mode, originalAborted: original.aborted, upstreamAborted: upstream.aborted,
        reason: upstream.reason?.name, requestAbortListeners: req.listenerCount('aborted'),
        responseCloseListeners: res.listenerCount('close')});
      settled.resolve();
    });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const client = http.get(`http://127.0.0.1:${server.address().port}`);
    client.on('error', () => {}); client.on('response', res => res.resume());
    try {await admitted.promise; if (mode === 'disconnect') client.destroy(); await settled.promise;}
    finally {client.destroy(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
  }
  assert.deepEqual(rows.map(row => [row.mode, row.originalAborted, row.upstreamAborted, row.reason]),
    [['disconnect', true, true, 'AbortError'], ['normal', false, false, undefined], ['timeout', false, true, 'TimeoutError']]);
  for (const row of rows) {assert.equal(row.requestAbortListeners, 0); assert.equal(row.responseCloseListeners, 0);}
  save('http', {rows, nativeLoopback: true, limit: 'Original request-context adapter, not all routes or upstream effect rollback'});
});

test('W8 residual filesystem watcher invalid replacement stop and new generation remain separated', {timeout: 10000}, async t => {
  const keepAlive = setInterval(() => {}, 1000);
  t.after(() => clearInterval(keepAlive));
  const directory = path.join(root, 'watcher'); fs.mkdirSync(directory);
  const config = path.join(directory, 'pilotdeck.yaml');
  fs.writeFileSync(config, 'schemaVersion: 1\n');
  process.env.PILOTDECK_CONFIG_PATH = config;
  const watcher = await import('../../ui/server/services/pilotdeckConfigWatcher.js');
  const first = [], second = [], arrived = gate(), restarted = gate();
  const replace = text => {const temporary = path.join(directory, 'next.yaml'); fs.writeFileSync(temporary, text); fs.renameSync(temporary, config);};
  try {
    await watcher.startPilotDeckConfigWatcher({onEvent: event => {first.push(event); arrived.resolve();}});
    replace('schemaVersion: [broken'); await arrived.promise;
    assert.equal(first.length, 1); assert.equal(first[0].validation.valid, false);
    watcher.stopPilotDeckConfigWatcher();
    replace('schemaVersion: [retired');
    await watcher.startPilotDeckConfigWatcher({onEvent: event => {second.push(event); restarted.resolve();}});
    replace('schemaVersion: [new-generation'); await restarted.promise;
    assert.equal(first.length, 1); assert.equal(second.length, 1); assert.equal(second[0].validation.valid, false);
    assert.equal(second[0].source, 'watcher');
    save('watcher', {first, second, realFsWatch: true, invalidConfigNeverReloaded: true,
      limit: 'Invalid config publication and stop/restart generations; no valid-config subsystem reload or admitted-realpath hold proof'});
  } finally {watcher.stopPilotDeckConfigWatcher(); clearInterval(keepAlive);}
});

test('W8 residual desktop command dispatch order and preload subscription retain exact channel boundaries', () => {
  const main = fs.readFileSync(new URL('../../apps/desktop/src/main.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('main.ts', main, ts.ScriptTarget.Latest, true);
  const declaration = ast.statements.find(node => node.name?.text === 'dispatchDesktopCommand');
  assert.ok(declaration);
  const calls = [], state = normalizeMenuState({ready: true, hasProject: true, canFind: true, canNewConversation: true, blocked: false});
  const context = vm.createContext({commandEnabled, desktopMenuState: state, isQuitting: false, process: {platform: 'darwin'},
    app: {show() {calls.push('app.show');}}, mainWindow: {isDestroyed: () => false, isVisible: () => false, isMinimized: () => true,
      show() {calls.push('show');}, restore() {calls.push('restore');}, focus() {calls.push('focus');}, webContents: {send(...args) {calls.push(args);}}}});
  vm.runInContext(ts.transpileModule(declaration.getText(ast) + '\nglobalThis.dispatch = dispatchDesktopCommand;',
    {compilerOptions: {target: ts.ScriptTarget.ES2022}}).outputText, context);
  for (const command of desktopCommands) {
    calls.length = 0; context.dispatch(command);
    assert.deepEqual(calls, ['app.show', 'show', 'restore', 'focus', ['pilotdeck:command', command]]);
  }
  for (const state of [{ready: false}, {ready: true, blocked: true}, {ready: true}]) {
    context.desktopMenuState = normalizeMenuState(state); calls.length = 0;
    for (const command of ['new-conversation', 'files', 'find', 'unknown']) context.dispatch(command);
    assert.deepEqual(calls, []);
  }
  context.isQuitting = true; context.desktopMenuState = state; context.dispatch('settings'); assert.deepEqual(calls, []);
  const preload = fs.readFileSync(new URL('../../apps/desktop/src/preload.ts', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('preload.ts', preload, ts.ScriptTarget.Latest, true);
  const code = parsed.statements.filter(node => !ts.isImportDeclaration(node)).map(node => node.getText(parsed)).join('\n');
  const ipc = new EventEmitter(), received = [], invoked = [];
  ipc.invoke = (channel, ...args) => {invoked.push({channel, args}); return Promise.resolve('original-result');};
  const pre = vm.createContext({process: {platform: 'darwin'}, installWindowChrome() {}, ipcRenderer: ipc,
    contextBridge: {exposeInMainWorld(_name, value) {pre.api = value;}}});
  vm.runInContext(ts.transpileModule(code, {compilerOptions: {target: ts.ScriptTarget.ES2022}}).outputText, pre);
  const unsubscribe = pre.api.onCommand(command => received.push(command));
  ipc.emit('pilotdeck:command', {}, 'files'); unsubscribe(); ipc.emit('pilotdeck:command', {}, 'chat');
  assert.deepEqual(received, ['files']); assert.equal(ipc.listenerCount('pilotdeck:command'), 0);
  pre.api.pickFiles({multiple: true}); pre.api.retryRuntime();
  assert.deepEqual(invoked.map(row => row.channel), ['pilotdeck:pick-files', 'pilotdeck:retry-runtime']);
  save('desktop', {commands: [...desktopCommands], order: ['app.show', 'show', 'restore', 'focus', 'send'],
    refusedStates: 3, callbacksRemoved: true, invoked, controlledVm: true, nativeElectron: false,
    limit: 'Original AST-selected dispatch and preload code with controlled Electron ports; not actual native IPC serialization or installed release'});
});
