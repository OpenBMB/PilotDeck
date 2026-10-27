import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function fixture() {
  const createChild = () => Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() { return true; } });
  const child = createChild(); const children = [];
  const timers = new Map(); let next = 0; let parsed = 0;
  const source = readFileSync('ui/server/utils/plugin-process-manager.js', 'utf8').replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({startPluginServer, getPluginPort, isPluginRunning})`, {
    spawn: () => { const selected = children.length ? createChild() : child; children.push(selected); return selected; },
    path: { join: (...parts) => parts.join('/') }, process: { env: {}, platform: 'fixture' },
    console: { log() {}, warn() {}, error() {} }, logUiServerCatch() {},
    JSON: { parse(value) { parsed++; return JSON.parse(value); } },
    setTimeout(callback) { const id = ++next; timers.set(id, callback); return id; }, clearTimeout(id) { timers.delete(id); },
  });
  return { api, child, children, timers, parsed: () => parsed, emit: value => child.stdout.emit('data', Buffer.from(value)) };
}

test('plugin readiness parses completed lines once and requires the complete ready line', async () => {
  const f = fixture(); const starting = f.api.startPluginServer('original', '/unused', 'server.js');
  try {
    for (let index = 0; index < 20; index++) f.emit(`{"log":${index}}\n`);
    assert.equal(f.parsed(), 20, 'previous startup log lines must not be retained and reparsed');
    f.emit('{"ready":true,"port":43210}');
    assert.equal(f.api.getPluginPort('original'), null);
    f.emit('\n');
    assert.equal(await starting, 43210);
    f.emit('{"ready":true,"port":43211}\n');
    assert.equal(f.api.getPluginPort('original'), 43210);
    assert.equal(f.timers.size, 0);
  } finally { f.child.emit('exit', 0); await starting.catch(() => undefined); }
});

test('plugin readiness discards oversized line across chunks and accepts the next bounded ready line', async () => {
  const f = fixture(); const starting = f.api.startPluginServer('original', '/unused', 'server.js');
  try {
    f.emit('{"padding":"');
    for (let index = 0; index < 8; index++) f.emit('x'.repeat(16 * 1024));
    f.emit('","ready":true,"port":43211}\n');
    assert.equal(f.api.getPluginPort('original'), null, 'oversized startup line cannot publish readiness');
    f.emit('{"ready":true,'); f.emit('"port":43210}\n');
    assert.equal(await starting, 43210);
    assert.equal(f.parsed(), 1, 'oversized partial line is discarded without JSON parsing');
    assert.equal(f.timers.size, 0);
  } finally { f.child.emit('exit', 0); await starting.catch(() => undefined); }
});

test('retired plugin stdout and exit cannot remove or replace a new ready generation', async () => {
  const f = fixture(); const first = f.api.startPluginServer('original', '/unused', 'server.js');
  f.emit('{"ready":true,"port":43210}\n'); await first;
  f.child.emit('exit', 0);
  const second = f.api.startPluginServer('original', '/unused', 'server.js');
  const next = f.children[1]; next.stdout.emit('data', Buffer.from('{"ready":true,"port":43211}\n')); await second;
  try {
    f.emit('{"ready":true,"port":43212}\n'); f.child.emit('exit', 0);
    assert.equal(f.api.isPluginRunning('original'), true);
    assert.equal(f.api.getPluginPort('original'), 43211);
    assert.equal(f.timers.size, 0);
  } finally { next.emit('exit', 0); }
});
