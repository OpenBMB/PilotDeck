import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {TerminalSessionRegistry} from '../../ui/server/services/terminalSessionRegistry.js';
import {createNodeTerminalPtyPort} from '../../ui/server/services/terminalPtyPort.js';

test('W8 batch1 terminal disposal waits original and replaced PTY exit confirmations', async () => {
  const makePty = () => {
    const listeners = new Set();
    return {kills: 0, kill() {this.kills++;},
      onExit(fn) {listeners.add(fn); return {dispose: () => listeners.delete(fn)};},
      exit() {for (const fn of [...listeners]) fn({exitCode: 0});},
    };
  };
  const registry = new TerminalSessionRegistry();
  const old = makePty(), current = makePty();
  let reentrant;
  current.kill = () => {current.kills++; reentrant = registry.disposeAsync();};
  registry.register('terminal', {pty: old, ws: {}});
  registry.replace('terminal');
  registry.register('terminal', {pty: current, ws: {}});
  assert.equal(typeof registry.disposeAsync, 'function', 'shutdown needs an original PTY exit confirmation boundary');
  let settled = false;
  const disposing = registry.disposeAsync();
  assert.equal(registry.disposeAsync(), disposing);
  assert.equal(reentrant, disposing);
  disposing.then(() => {settled = true;});
  await new Promise(setImmediate);
  assert.equal(settled, false);
  assert.equal(old.kills, 1);
  assert.equal(current.kills, 1);
  assert.equal(registry.get('terminal').pty, current, 'current retiring owner remains until exit');
  assert.equal(registry.reconnect('terminal', current, {}), null);
  current.exit();
  await new Promise(setImmediate);
  assert.equal(settled, false, 'replaced PTY is still physically unconfirmed');
  old.exit();
  await disposing;
  assert.equal(settled, true);
  assert.equal(registry.size, 0);
  assert.equal(old.kills, 1);
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'terminal-exit.json'), JSON.stringify({
    oldKills: old.kills, currentKills: current.kills, heldUntilBothExit: true,
    limits: 'Original registry and controlled PTY onExit ports; physical native PTY checked separately.',
  }, null, 2));
});

test('W8 batch1 native PTY disposal waits actual onExit and original child disappearance', async () => {
  const require = createRequire(new URL('../../ui/package.json', import.meta.url));
  const port = createNodeTerminalPtyPort(require('node-pty'));
  const native = port.spawn({shell: '/bin/sh', args: ['-c', 'exec /bin/cat'], name: 'xterm',
    cols: 80, rows: 24, cwd: process.env.TMPDIR, env: {...process.env}});
  let exitObserved = false;
  const exited = new Promise(resolve => native.onExit(event => {exitObserved = true; resolve(event);}));
  const registry = new TerminalSessionRegistry();
  registry.register('native-terminal', {pty: native, ws: {}});
  try {
    process.kill(native.pid, 0);
    await registry.disposeAsync();
    assert.equal(exitObserved, true);
    await exited;
    assert.equal(registry.size, 0);
    assert.throws(() => process.kill(native.pid, 0), {code: 'ESRCH'});
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'terminal-native-exit.json'), JSON.stringify({
      pid: native.pid, exitObserved, registrySize: registry.size, childAbsent: true,
      limits: 'Existing local node-pty with /bin/sh exec /bin/cat; no installed desktop or full Web server.',
    }, null, 2));
  } finally {
    if (!exitObserved) {try {native.kill('SIGKILL');} catch {} await exited;}
  }
});

test('W8 batch1 natural PTY exit preserves existing Web completion notification snapshot', async () => {
  let exit;
  const socket = {};
  const pty = {kill: () => assert.fail('natural exit must not send kill'), onExit: callback => {exit = callback; return {dispose() {}};}};
  const registry = new TerminalSessionRegistry();
  registry.register('natural', {pty, ws: socket});
  exit({exitCode: 0});
  assert.equal(registry.complete('natural', pty).ws, socket);
  await registry.disposeAsync();
  assert.equal(registry.size, 0);
});

test('W8 batch1 synchronous terminal disposal cannot manufacture missing exit confirmation', async () => {
  let kills = 0;
  const registry = new TerminalSessionRegistry();
  registry.register('unconfirmed', {pty: {kill: () => {kills++;}}, ws: {}});
  registry.dispose();
  await assert.rejects(registry.disposeAsync(), /exit confirmation is unavailable/);
  assert.equal(kills, 1);
});

test('W8 batch1 shutdown joins rejected PTYs registered during kill and while exit is held', async () => {
  const registry = new TerminalSessionRegistry();
  const makePty = () => {
    let exit;
    return {kills: 0, kill() {this.kills++;},
      onExit(callback) {exit = callback; return {dispose() {}};},
      exit() {exit?.({exitCode: 0});},
    };
  };
  const original = makePty(), reentrant = makePty(), delayed = makePty();
  original.kill = () => {
    original.kills++;
    assert.equal(registry.register('reentrant', {pty: reentrant}), null);
  };
  registry.register('original', {pty: original});
  const disposing = registry.disposeAsync();
  let settled = false;
  disposing.then(() => {settled = true;});
  await new Promise(setImmediate);
  assert.equal(registry.register('delayed', {pty: delayed}), null);
  original.exit();
  await new Promise(setImmediate);
  assert.equal(settled, false, 'rejected reentrant PTY still owns a physical exit');
  reentrant.exit();
  await new Promise(setImmediate);
  assert.equal(settled, false, 'registration while exit was held must also join shutdown');
  delayed.exit();
  await disposing;
  assert.deepEqual([original.kills, reentrant.kills, delayed.kills], [1, 1, 1]);
  assert.equal(registry.size, 0);
});

test('W8 batch1 failed exit subscription retires new PTY and rejects shutdown with original error', async () => {
  const registry = new TerminalSessionRegistry();
  const originalError = new Error('original onExit subscription failure');
  const pty = {kills: 0, kill() {this.kills++;}, onExit() {throw originalError;}};
  assert.throws(() => registry.register('unobserved', {pty}), error => error === originalError);
  assert.equal(pty.kills, 1, 'failed publication still owns cleanup of the spawned PTY');
  assert.equal(registry.get('unobserved'), null, 'unobservable PTY must not become interactive');
  await assert.rejects(registry.disposeAsync(), error => error === originalError);
  assert.equal(pty.kills, 1);
});

test('W8 batch1 original Web shell callback refuses physical spawn after terminal shutdown', async () => {
  const file = fs.readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const source = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleShellConnection').getText(parsed);
  const registry = new TerminalSessionRegistry();
  await registry.disposeAsync();
  const callbacks = new Map(), sent = [];
  const socket = {readyState: 1, on: (name, fn) => callbacks.set(name, fn), send: data => sent.push(JSON.parse(data))};
  const context = vm.createContext({
    webSocketSends: {isDisposed: false},
    terminalSessions: registry, terminalPty: {spawn() {assert.fail('shutdown must prevent physical PTY spawn');}},
    console: {log() {}, error() {}, warn() {}}, process, path, Buffer,
    fs: {statSync: () => ({isDirectory: () => true})},
    getDefaultPtyShell: () => ({shell: '/bin/sh', args: command => ['-c', command], kind: 'posix'}),
    WebSocket: {OPEN: 1}, logUiServerCatch() {},
  });
  vm.runInContext(source + '\nglobalThis.connect = handleShellConnection;', context);
  context.connect(socket);
  await callbacks.get('message')(JSON.stringify({type: 'init', projectPath: '/fixture', isPlainShell: true, initialCommand: 'cat'}));
  assert.deepEqual(sent.filter(frame => frame.type === 'error'), [{type: 'error', message: 'Terminal server is shutting down'}]);
});

test('W8 batch1 replacement kill refusal still retires the newly spawned PTY', async () => {
  const registry = new TerminalSessionRegistry();
  const originalError = new Error('old PTY kill failed');
  const old = {kill() {throw originalError;}, onExit() {return {dispose() {}};}};
  let exit;
  const next = {kills: 0, kill() {this.kills++;}, onExit(callback) {exit = callback; return {dispose() {}};}};
  registry.register('terminal', {pty: old});
  assert.throws(() => registry.register('terminal', {pty: next}), error => error === originalError);
  assert.equal(registry.get('terminal').pty, old);
  assert.equal(next.kills, 1);
  let settled = false;
  const disposing = registry.disposeAsync();
  disposing.then(() => {settled = true;}, () => {settled = true;});
  await new Promise(setImmediate);
  assert.equal(settled, false, 'new PTY cleanup joins shutdown even though old replacement failed');
  exit({exitCode: 0});
  await assert.rejects(disposing, error => error === originalError);
  assert.equal(next.kills, 1);
});

test('W8 batch1 reentrant replacement retains the rejected outer PTY until exit', async () => {
  const registry = new TerminalSessionRegistry();
  const makePty = () => {
    let exit;
    return {kills: 0, kill() {this.kills++;}, onExit(callback) {exit = callback; return {dispose() {}};}, exit() {exit?.({exitCode: 0});}};
  };
  const old = makePty(), outer = makePty(), winner = makePty();
  old.kill = () => {old.kills++; registry.register('terminal', {pty: winner});};
  registry.register('terminal', {pty: old});
  assert.equal(registry.register('terminal', {pty: outer}), null);
  assert.equal(registry.get('terminal').pty, winner);
  const disposing = registry.disposeAsync();
  let settled = false;
  disposing.then(() => {settled = true;});
  old.exit(); winner.exit();
  await new Promise(setImmediate);
  assert.equal(settled, false);
  outer.exit();
  await disposing;
  assert.deepEqual([old.kills, outer.kills, winner.kills], [1, 1, 1]);
});

test('W8 batch1 rejected late PTY kill error propagates through the held shutdown', async () => {
  const registry = new TerminalSessionRegistry();
  let exit;
  registry.register('held', {pty: {kill() {}, onExit(callback) {exit = callback; return {dispose() {}};}}});
  const disposing = registry.disposeAsync();
  const originalError = new Error('late PTY kill failed');
  const late = {kills: 0, kill() {this.kills++; throw originalError;}, onExit() {return {dispose() {}};}};
  assert.throws(() => registry.register('late', {pty: late}), error => error === originalError);
  exit({exitCode: 0});
  await assert.rejects(disposing, error => error === originalError);
  assert.equal(late.kills, 1);
});

test('W8 batch1 subscription and kill failures both remain in shutdown refusal', async () => {
  const registry = new TerminalSessionRegistry();
  const subscribeError = new Error('listener failed'), killError = new Error('kill failed');
  const pty = {kills: 0, kill() {this.kills++; throw killError;}, onExit() {throw subscribeError;}};
  assert.throws(() => registry.register('failed', {pty}), error =>
    error instanceof AggregateError && error.errors.includes(subscribeError) && error.errors.includes(killError));
  await assert.rejects(registry.disposeAsync(), error =>
    error instanceof AggregateError && error.errors.includes(subscribeError) && error.errors.includes(killError));
  assert.equal(pty.kills, 1);
});

test('W8 batch1 original Web shell callback owns native PTY input output and exit drain', async () => {
  const file = fs.readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('index.js', file, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const source = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleShellConnection').getText(parsed);
  const require = createRequire(new URL('../../ui/package.json', import.meta.url));
  const port = createNodeTerminalPtyPort(require('node-pty'));
  const registry = new TerminalSessionRegistry();
  const callbacks = new Map(), sent = [];
  let native, exited, outputObserved;
  const output = new Promise(resolve => {outputObserved = resolve;});
  const socket = {readyState: 1, on: (name, fn) => callbacks.set(name, fn), send(data) {
    const frame = JSON.parse(data);
    sent.push(frame);
    if (frame.type === 'output' && frame.data.includes('w8-native-roundtrip')) outputObserved();
  }};
  const context = vm.createContext({
    webSocketSends: {isDisposed: false},
    terminalSessions: registry, terminalPty: {spawn(options) {
      native = port.spawn(options);
      exited = new Promise(resolve => native.onExit(resolve));
      return native;
    }},
    console: {log() {}, error() {}, warn() {}}, process, path, Buffer, fs,
    getDefaultPtyShell: () => ({shell: '/bin/sh', args: command => ['-c', command], kind: 'posix'}),
    WebSocket: {OPEN: 1}, logUiServerCatch() {}, SHELL_URL_PARSE_BUFFER_LIMIT: 4096,
    stripAnsiSequences: value => value, extractUrlsFromText: () => [],
    normalizeDetectedUrl: () => null, shouldAutoOpenUrlFromOutput: () => false,
  });
  vm.runInContext(source + '\nglobalThis.connect = handleShellConnection;', context);
  context.connect(socket);
  try {
    await callbacks.get('message')(JSON.stringify({type: 'init', projectPath: process.env.TMPDIR,
      isPlainShell: true, initialCommand: 'exec /bin/cat'}));
    assert.ok(native, 'original callback must spawn the real selected PTY');
    assert.equal(registry.size, 1);
    await callbacks.get('message')(JSON.stringify({type: 'input', data: 'w8-native-roundtrip\n'}));
    await output;
    await registry.disposeAsync();
    await exited;
    assert.equal(registry.size, 0);
    assert.throws(() => process.kill(native.pid, 0), {code: 'ESRCH'});
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'terminal-web-native-exit.json'), JSON.stringify({
      pid: native.pid, inputOutputObserved: true, childAbsent: true, registrySize: registry.size,
      outputFrames: sent.filter(frame => frame.type === 'output').length,
      limits: 'Original handleShellConnection body plus real local node-pty and controlled socket; not live HTTP/WebSocket listener or installed desktop.',
    }, null, 2));
  } finally {
    if (native) {
      try {process.kill(native.pid, 0); native.kill('SIGKILL');} catch {}
      await exited;
    }
  }
});
