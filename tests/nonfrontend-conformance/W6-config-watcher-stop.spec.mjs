import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

test('stop during watcher path acquisition prevents a late watcher publication', async () => {
  let release;
  let entered;
  const acquired = new Promise(resolve => { entered = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const watchers = [];
  const source = readFileSync('ui/server/services/pilotdeckConfigWatcher.js', 'utf8')
    .replace(/^import .*?;\n/gms, '')
    .replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({ startPilotDeckConfigWatcher, stopPilotDeckConfigWatcher })`, {
    fs: {
      statSync: () => ({ size: 1, mtimeMs: 1 }),
      watch() {
        const watcher = { closed: false, on() {}, close() { this.closed = true; } };
        watchers.push(watcher);
        return watcher;
      },
    },
    fsPromises: { mkdir: async () => {}, async realpath(value) { entered(); await gate; return value; } },
    path: { dirname: () => '/fixture', resolve: value => value, basename: () => 'pilotdeck.yaml' },
    getPilotDeckConfigPath: () => '/fixture/pilotdeck.yaml',
    readPilotDeckConfigFile() { assert.fail('no change callback admitted'); },
    serializePilotDeckConfigResponse() { assert.fail('no response serialization'); },
    reloadPilotDeckConfig() { assert.fail('no runtime reload'); },
    logUiServerCatch() {},
    console: { log() {}, warn() {} },
    setTimeout() { assert.fail('no debounce timer admitted'); },
    clearTimeout() {},
  });
  const starting = api.startPilotDeckConfigWatcher();
  await acquired;
  api.stopPilotDeckConfigWatcher();
  release();
  try {
    await starting;
    assert.equal(watchers.filter(watcher => !watcher.closed).length, 0);
  } finally {
    api.stopPilotDeckConfigWatcher();
    assert.ok(watchers.every(watcher => watcher.closed));
  }
});
