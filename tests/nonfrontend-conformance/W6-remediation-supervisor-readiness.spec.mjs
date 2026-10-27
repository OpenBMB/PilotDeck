import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import net from 'node:net';
import { waitForPort } from '../../ui/server/webRuntimeSupervisor.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture({ restart = false, sop = false, holdClose = false } = {}) {
  const timers = new Map(); const sockets = []; const children = []; let now = 0;
  const processLike = Object.assign(new EventEmitter(), { argv: [], env: {}, execPath: '/fixture/node', platform: 'darwin', cwd: () => '/fixture', pid: 1 });
  const source = readFileSync('ui/server/webRuntimeSupervisor.js', 'utf8').replace(/^import[\s\S]*?;\n/gm, '').replaceAll('export ', '').replaceAll('import.meta.url', '"fixture"');
  const api = runInNewContext(`${source}\n;({waitForPort,createRuntimeSupervisor})`, {
    path, os: { tmpdir: () => '/fixture' }, fileURLToPath: () => '/fixture/ui/server/webRuntimeSupervisor.js', process: processLike,
    net: { createConnection() { const socket = new EventEmitter(); socket.destroyed = false; socket.destroy = () => { socket.destroyed = true; }; socket.end = () => {}; sockets.push(socket); return socket; } },
    Date: class extends Date { static now() { return now; } },
    setTimeout(callback, delay) { const id = {}; timers.set(id, { callback, delay }); return id; }, clearTimeout(id) { timers.delete(id); },
    AbortController, existsSync: () => false, unlinkSync() {}, readLocalSopConfig: () => null, getRestartRequestFile: () => '/fixture/restart', RESTART_EXIT_CODE: 42,
    console, logUiServerCatch() {}, spawnManaged() { throw new Error('native spawn prohibited'); }, stopProcessTree() { throw new Error('native stop prohibited'); },
  });
  const supervisor = api.createRuntimeSupervisor({ mode: 'start-built', env: {}, localSopConfig: () => sop ? {} : null,
    spawnImpl() { const child = Object.assign(new EventEmitter(), { exitCode: null, connected: true, killed: false, states: [] }); child.send = value => child.states.push(value); child.kill = signal => { child.killed = true; if (!holdClose) queueMicrotask(() => child.emit('close', null, signal)); }; children.push(child); return child; },
    exists: () => restart, unlink() {}, processLike, exit() {}, log() {}, error() {},
  });
  const fire = delay => { const entry = [...timers].find(([, timer]) => timer.delay === delay); assert.ok(entry, `timer ${delay}`); timers.delete(entry[0]); now += delay; entry[1].callback(); };
  const start = () => { supervisor.run(); children[0].emit('message', { type: 'pilotdeck:configuration-state', configuration: { state: 'ready' } }); };
  return { ...api, supervisor, sockets, timers, children, fire, start };
}

test('Supervisor port wait total deadline destroys a silent original socket', async () => {
  const f = fixture(); let result; const pending = f.waitForPort(12345, '127.0.0.1', 100).then(() => { result = 'ready'; }, error => { result = error; });
  assert.equal(f.sockets.length, 1); f.fire(100); await pending;
  assert.match(String(result), /Timed out/); assert.equal(f.sockets[0].destroyed, true); assert.equal(f.timers.size, 0);
  assert.equal(f.sockets[0].listenerCount('connect'), 0); assert.equal(f.sockets[0].listenerCount('error'), 0);
});

test('Supervisor port wait success destroys original probe and retires deadline', async () => {
  const f = fixture(); const pending = f.waitForPort(12345); f.sockets[0].emit('connect'); await pending;
  assert.equal(f.sockets[0].destroyed, true); assert.equal(f.timers.size, 0); assert.equal(f.sockets[0].listenerCount('error'), 0);
});

for (const mode of ['close', 'error', 'configuration', 'shutdown']) test(`Supervisor ${mode} cancels original pending readiness socket`, async () => {
  const f = fixture(); f.start(); const old = f.sockets[0];
  if (mode === 'close') f.children[1].emit('close', 1, null);
  if (mode === 'error') f.children[1].emit('error', new Error('original spawn'));
  if (mode === 'configuration') f.children[0].emit('message', { type: 'pilotdeck:configuration-state', configuration: { state: 'invalid' } });
  if (mode === 'shutdown') await f.supervisor.stop('SIGINT');
  await tick(); assert.equal(old.destroyed, true); assert.equal(f.timers.size, 0);
  const count = f.children[0].states.length; old.emit('connect'); assert.equal(f.children[0].states.length, count);
  assert.equal(old.listenerCount('connect'), 0); assert.equal(old.listenerCount('error'), 0);
  if (mode !== 'shutdown') await f.supervisor.stop('SIGINT');
});

test('Supervisor retry retires old backoff and only replacement can publish ready', async () => {
  const f = fixture(); f.start(); const old = f.sockets[0]; old.emit('error', new Error('not ready'));
  assert.ok([...f.timers.values()].some(timer => timer.delay === 250)); f.children[1].emit('close', 1, null);
  assert.equal(f.timers.size, 0); f.children[0].emit('message', { type: 'pilotdeck:retry-gateway' });
  await tick(); assert.equal(f.sockets.length, 2); const replacement = f.sockets[1]; old.emit('connect'); await tick();
  assert.equal(f.children[0].states.filter(value => value.state === 'ready').length, 0);
  replacement.emit('connect'); await tick(); assert.equal(f.children[0].states.filter(value => value.state === 'ready').length, 1);
  assert.equal(f.timers.size, 0); await f.supervisor.stop('SIGINT');
});

test('Supervisor failed probe retries before original absolute deadline', async () => {
  const f = fixture(); const pending = f.waitForPort(12345, '127.0.0.1', 1000); f.sockets[0].emit('error', new Error('refused'));
  f.fire(250); assert.equal(f.sockets.length, 2); f.sockets[1].emit('connect'); await pending;
  assert.ok(f.sockets.every(socket => socket.destroyed)); assert.equal(f.timers.size, 0);
});

test('Supervisor native dynamic loopback probe releases its physical socket after readiness', async () => {
  const sockets = new Set(); let accepted = 0;
  const server = net.createServer(socket => { accepted++; sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await waitForPort(server.address().port, '127.0.0.1', 1000);
    for (let count = 0; count < 10 && sockets.size; count++) await tick();
    assert.equal(accepted, 1); assert.equal(sockets.size, 0);
  } finally { for (const socket of sockets) socket.destroy(); await new Promise(resolve => server.close(resolve)); }
});

for (const message of [
  { type: 'pilotdeck:configuration-state', configuration: { state: 'invalid' } },
  { type: 'pilotdeck:configuration-state', configuration: { state: 'ready' } },
  { type: 'pilotdeck:retry-gateway' },
]) test(`Supervisor retired server ${message.type}/${message.configuration?.state ?? ''} cannot change replacement`, async () => {
  const f = fixture({ restart: true }); f.start(); const oldServer = f.children[0]; oldServer.emit('close', 42, null); await tick();
  const server = f.supervisor.child; assert.notEqual(server, oldServer); assert.ok(server);
  if (message.configuration?.state === 'invalid') server.emit('message', { type: 'pilotdeck:configuration-state', configuration: { state: 'ready' } });
  const gateway = f.supervisor.children.get('gateway'); const count = f.children.length; const states = server.states.length;
  oldServer.emit('message', message); await tick();
  assert.equal(f.supervisor.children.get('gateway'), gateway); assert.equal(f.children.length, count); assert.equal(server.states.length, states);
  await f.supervisor.stop('SIGINT');
});

test('Supervisor repeated stop shares original held child shutdown settlement', async () => {
  const f = fixture({ holdClose: true }); f.supervisor.run(); const server = f.children[0];
  let settled = false; const first = f.supervisor.stop('SIGINT'); const second = f.supervisor.stop('SIGINT'); void second.then(() => { settled = true; });
  try { await tick(); assert.equal(settled, false); assert.equal(first, second); }
  finally { server.emit('close', null, 'SIGINT'); await first; await second; }
  assert.equal(f.timers.size, 0);
});

test('Supervisor shutdown retires pending SOP startup timer before child closes', async () => {
  const f = fixture({ sop: true, holdClose: true }); f.supervisor.run(); const child = f.children[0];
  const pending = f.supervisor.stop('SIGINT');
  try { assert.equal([...f.timers.values()].some(timer => timer.delay === 300000), false); }
  finally { child.emit('close', null, 'SIGINT'); await pending; }
  assert.equal(f.timers.size, 0);
});

test('Supervisor retired SOP error cannot stop restarted original runtime', async () => {
  const f = fixture({ sop: true, restart: true }); f.supervisor.run(); const old = f.children[0]; old.emit('message', { type: 'pilotdeck:sop-ready', publishToken: 'fixture' });
  f.supervisor.child.emit('close', 42, null); await tick(); const replacement = f.supervisor.children.get('sop');
  assert.notEqual(replacement, old); old.emit('error', new Error('retired SOP error')); await tick();
  assert.equal(f.supervisor.children.get('sop'), replacement); assert.equal(replacement.killed, false);
  await f.supervisor.stop('SIGINT');
});

test('Supervisor explicit stop joins critical-exit drain while original Gateway close is held', async () => {
  const f = fixture({ holdClose: true }); f.start(); const gateway = f.children[1]; f.children[0].emit('close', 1, null);
  let settled = false; const pending = f.supervisor.stop('SIGINT'); void pending.then(() => { settled = true; });
  try { await tick(); assert.equal(settled, false); }
  finally { gateway.emit('close', null, 'SIGTERM'); await pending; }
  assert.equal(f.timers.size, 0);
});

test('Supervisor injected child force timeout fails and keeps original owner', async () => {
  const f = fixture({ holdClose: true }); f.supervisor.run(); const child = f.children[0];
  const pending = f.supervisor.stop('SIGTERM').then(value => ({ value }), error => ({ error }));
  f.fire(20000); f.fire(1000); const result = await pending;
  assert.equal(result.error.reason, 'processStopFailed'); assert.equal(f.supervisor.child, child); assert.equal(f.timers.size, 0);
  child.emit('close', null, 'SIGKILL'); assert.equal(f.supervisor.child, child);
});
