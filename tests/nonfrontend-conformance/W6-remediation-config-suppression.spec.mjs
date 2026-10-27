import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function fixture() {
  const timers = new Map(); const watchers = []; let nextTimer = 0; let revision = 1; let reloads = 0;
  const source = readFileSync('ui/server/services/pilotdeckConfigWatcher.js', 'utf8')
    .replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({ startPilotDeckConfigWatcher, stopPilotDeckConfigWatcher, suppressNextWatchEvent })`, {
    fs: { statSync: () => ({ size: revision, mtimeMs: revision }), watch(_dir, _options, callback) {
      const watcher = { callback, closed: false, on() {}, close() { this.closed = true; } }; watchers.push(watcher); return watcher;
    } },
    fsPromises: { mkdir: async () => {}, realpath: async value => value },
    path: { dirname: () => '/fixture', resolve: value => value, basename: () => 'pilotdeck.yaml' },
    getPilotDeckConfigPath: () => '/fixture/pilotdeck.yaml',
    readPilotDeckConfigFile: () => ({ config: { revision } }),
    serializePilotDeckConfigResponse: () => ({ validation: { valid: true } }),
    reloadPilotDeckConfig: async () => { reloads++; }, logUiServerCatch() {}, console: { log() {}, warn() {} },
    setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
  const flush = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };
  return { api, timers, get reloads() { return reloads; }, async change() {
    revision++; watchers.findLast(watcher => !watcher.closed).callback('change', 'pilotdeck.yaml');
    const [id, timer] = [...timers].find(([, timer]) => timer.delay === 250);
    timers.delete(id); timer.callback(); await flush();
  }, expire() { const [id, timer] = [...timers].find(([, timer]) => timer.delay === 1500); timers.delete(id); timer.callback(); } };
}

test('config watcher stop clears suppression state before observing a new generation edit', async () => {
  const f = fixture(); await f.api.startPilotDeckConfigWatcher(); f.api.suppressNextWatchEvent();
  f.api.stopPilotDeckConfigWatcher(); await f.api.startPilotDeckConfigWatcher();
  try { await f.change(); assert.equal(f.reloads, 1); }
  finally { f.api.stopPilotDeckConfigWatcher(); }
});

test('config watcher stop retires suppression and its timer before a new generation', async () => {
  const f = fixture(); await f.api.startPilotDeckConfigWatcher(); f.api.suppressNextWatchEvent();
  f.api.stopPilotDeckConfigWatcher();
  try {
    assert.equal(f.timers.size, 0, 'stopped watcher must release suppression timeout');
    await f.api.startPilotDeckConfigWatcher(); await f.change();
    assert.equal(f.reloads, 1, 'old suppression cannot hide new generation edits');
  } finally { f.api.stopPilotDeckConfigWatcher(); }
});

test('config watcher stale suppression expiry cannot consume current generation suppression', async () => {
  const f = fixture(); await f.api.startPilotDeckConfigWatcher(); f.api.suppressNextWatchEvent();
  const stale = [...f.timers.values()].find(timer => timer.delay === 1500).callback;
  f.api.stopPilotDeckConfigWatcher(); await f.api.startPilotDeckConfigWatcher(); f.api.suppressNextWatchEvent();
  try {
    stale(); await f.change();
    assert.equal(f.reloads, 0, 'retired callback must not alter current suppression');
    f.expire(); await f.change(); assert.equal(f.reloads, 1);
  } finally { f.api.stopPilotDeckConfigWatcher(); }
});

test('config watcher current suppression expires independently for each admitted write', async () => {
  const f = fixture(); await f.api.startPilotDeckConfigWatcher();
  try {
    f.api.suppressNextWatchEvent(); f.api.suppressNextWatchEvent(); f.expire(); await f.change();
    assert.equal(f.reloads, 0); f.expire(); await f.change(); assert.equal(f.reloads, 1);
  } finally { f.api.stopPilotDeckConfigWatcher(); }
});
