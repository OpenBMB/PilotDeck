import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import path from 'node:path';
import test from 'node:test';

test('config watcher latest path refresh wins when older realpath resolves after newer refresh', async () => {
  const timers = new Map(); const watchers = []; const gates = []; let timerId = 0; let calls = 0;
  const source = readFileSync('ui/server/services/pilotdeckConfigWatcher.js', 'utf8')
    .replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({ startPilotDeckConfigWatcher, stopPilotDeckConfigWatcher })`, {
    fs: { statSync: () => ({ size: 1, mtimeMs: 1 }), watch(directory, _options, callback) {
      const watcher = { directory, callback, closed: false, on() {}, close() { this.closed = true; } }; watchers.push(watcher); return watcher;
    } },
    fsPromises: { mkdir: async () => {}, realpath: async () => {
      if (calls++ === 0) return '/initial/pilotdeck.yaml';
      return new Promise(resolve => gates.push(resolve));
    } }, path, getPilotDeckConfigPath: () => '/link/pilotdeck.yaml',
    readPilotDeckConfigFile() { assert.fail('unchanged signature must not reload'); },
    serializePilotDeckConfigResponse() { assert.fail('unchanged signature'); },
    reloadPilotDeckConfig() { assert.fail('unchanged signature'); },
    logUiServerCatch() {}, console: { log() {}, warn() {} },
    setTimeout(callback) { timers.set(++timerId, callback); return timerId; }, clearTimeout(id) { timers.delete(id); },
  });
  const flush = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };
  await api.startPilotDeckConfigWatcher();
  try {
    const trigger = () => {
      watchers.find(watcher => !watcher.closed).callback('rename', 'pilotdeck.yaml');
      const [id, callback] = timers.entries().next().value; timers.delete(id); callback();
    };
    trigger(); trigger(); assert.equal(gates.length, 2);
    gates[1]('/newest/pilotdeck.yaml'); await flush();
    assert.deepEqual(watchers.filter(watcher => !watcher.closed).map(watcher => watcher.directory).sort(), ['/link', '/newest']);
    const newest = watchers.filter(watcher => !watcher.closed);
    gates[0]('/superseded/pilotdeck.yaml'); await flush();
    assert.deepEqual(watchers.filter(watcher => !watcher.closed), newest, 'late older resolution cannot replace latest watch handles');
  } finally { api.stopPilotDeckConfigWatcher(); assert.ok(watchers.every(watcher => watcher.closed)); }
});
