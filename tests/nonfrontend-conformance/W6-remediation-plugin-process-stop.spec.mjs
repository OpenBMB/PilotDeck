import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function fixture() {
  const child = Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(), stderr: new EventEmitter(), signals: [],
    kill(signal) { this.signals.push(signal); return true; },
  });
  const timers = new Map();
  let nextTimer = 0;
  const source = readFileSync('ui/server/utils/plugin-process-manager.js', 'utf8')
    .replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({ startPluginServer, stopPluginServer, stopAllPlugins, isPluginRunning })`, {
    spawn: () => child,
    path: { join: (...parts) => parts.join('/') },
    process: { env: {}, platform: 'fixture' },
    console: { log() {}, warn() {}, error() {} },
    logUiServerCatch() {},
    setTimeout(callback, ms) { const id = ++nextTimer; timers.set(id, { callback, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
  const ready = () => child.stdout.emit('data', Buffer.from('{"ready":true,"port":43210}\n'));
  return { api, child, timers, ready };
}

test('stop all retires a plugin that is still acquiring readiness', async () => {
  const f = fixture();
  const starting = f.api.startPluginServer('fixture', '/fixture', 'server.js');
  const result = starting.then(() => 'ready', () => 'cancelled');
  let stopped = false;
  const stop = f.api.stopAllPlugins().then(() => { stopped = true; });
  f.ready();
  await Promise.resolve();
  assert.equal(stopped, false);
  f.child.emit('exit', 0);
  await stop;
  try {
    assert.equal(await result, 'cancelled');
    assert.equal(f.api.isPluginRunning('fixture'), false);
  } finally {
    f.child.emit('exit', 0);
    f.timers.clear();
  }
});

test('force kill request does not confirm plugin physical exit', async () => {
  const f = fixture();
  const starting = f.api.startPluginServer('fixture', '/fixture', 'server.js');
  f.ready();
  await starting;
  let settled = false;
  const stopping = f.api.stopPluginServer('fixture').then(() => { settled = true; });
  const force = [...f.timers.values()].find(timer => timer.ms === 5000);
  assert.ok(force);
  force.callback();
  await Promise.resolve();
  try {
    assert.equal(settled, false);
  } finally {
    f.child.emit('exit', 0);
    await stopping;
    f.timers.clear();
  }
});

test('unconfirmed exit retains the stop failure and inventory until physical exit', async () => {
  const f = fixture();
  const starting = f.api.startPluginServer('fixture', '/fixture', 'server.js');
  f.ready();
  await starting;
  const stopping = f.api.stopPluginServer('fixture');
  const rejected = assert.rejects(stopping, error => error.code === 'result_unknown');
  const [forceId, force] = [...f.timers.entries()].find(([, timer]) => timer.ms === 5000);
  f.timers.delete(forceId);
  force.callback();
  const [confirmationId, confirmation] = [...f.timers.entries()].find(([, timer]) => timer.ms === 5000);
  f.timers.delete(confirmationId);
  confirmation.callback();
  await rejected;
  assert.equal(f.api.stopPluginServer('fixture'), stopping);
  assert.equal(f.api.isPluginRunning('fixture'), true);
  await assert.rejects(f.api.startPluginServer('fixture', '/fixture', 'server.js'), /stopping/);
  f.child.emit('exit', 0);
  assert.equal(f.api.isPluginRunning('fixture'), false);
  assert.equal(f.timers.size, 0);
});

test('synchronous physical exit during force kill leaves no confirmation timer', async () => {
  const f = fixture();
  const starting = f.api.startPluginServer('fixture', '/fixture', 'server.js');
  f.ready();
  await starting;
  f.child.kill = signal => {
    if (signal === 'SIGKILL') f.child.emit('exit', 0);
    return true;
  };
  const stopping = f.api.stopPluginServer('fixture');
  const [forceId, force] = [...f.timers.entries()].find(([, timer]) => timer.ms === 5000);
  f.timers.delete(forceId);
  force.callback();
  await stopping;
  assert.equal(f.timers.size, 0);
  assert.equal(f.api.isPluginRunning('fixture'), false);
});

