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
  await f.api.stopAllPlugins();
  f.ready();
  try {
    await starting;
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
