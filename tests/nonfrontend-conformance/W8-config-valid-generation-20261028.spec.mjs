import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {readPilotDeckConfigFile, serializePilotDeckConfigResponse} from '../../ui/server/services/pilotdeckConfig.js';
import {startPilotDeckConfigWatcher, stopPilotDeckConfigWatcher} from '../../ui/server/services/pilotdeckConfigWatcher.js';

const gate = () => {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('W8 valid config replacement retires held path acquisition before original reload publication', {timeout: 10000}, async () => {
  const root = process.env.W8_ARTIFACT_ROOT;
  assert(root && process.env.HOME.startsWith(root));
  const directory = path.join(root, 'valid-config');
  fs.mkdirSync(directory);
  const configPath = path.join(directory, 'pilotdeck.yaml');
  process.env.PILOTDECK_CONFIG_PATH = configPath;
  const text = value => `schemaVersion: 1\ncustomEnv:\n  W8_VALID_GENERATION: ${value}\n`;
  const replace = value => {
    const temporary = path.join(directory, 'replacement.yaml');
    fs.writeFileSync(temporary, text(value));
    fs.renameSync(temporary, configPath);
  };
  replace('baseline');
  const originalRealpath = fsPromises.realpath;
  const held = gate(), release = gate(), retiredResolved = gate(), published = gate();
  const first = [], second = [], timeline = [];
  let holdNext = false;
  fsPromises.realpath = async function(file, ...args) {
    if (file === configPath && holdNext) {
      holdNext = false;
      const resolved = await originalRealpath.call(this, file, ...args);
      timeline.push('old-path-acquisition-held');
      held.resolve();
      await release.promise;
      timeline.push('old-path-acquisition-released');
      retiredResolved.resolve();
      return resolved;
    }
    return originalRealpath.call(this, file, ...args);
  };
  const keepAlive = setInterval(() => {}, 1000);
  try {
    await startPilotDeckConfigWatcher({onEvent: event => first.push(event)});
    holdNext = true;
    replace('retired');
    await held.promise;
    assert.equal(process.env.W8_VALID_GENERATION, undefined);
    stopPilotDeckConfigWatcher();
    timeline.push('old-generation-stopped');
    replace('restart-baseline');
    await startPilotDeckConfigWatcher({onEvent: event => {second.push(event); published.resolve();}});
    timeline.push('new-generation-started');
    release.resolve();
    await retiredResolved.promise;
    await delay(350);
    assert.deepEqual(first, []);
    assert.deepEqual(second, []);
    assert.equal(process.env.W8_VALID_GENERATION, undefined);
    replace('current');
    const expected = serializePilotDeckConfigResponse(readPilotDeckConfigFile());
    await published.promise;
    timeline.push('new-valid-config-published');
    assert.equal(first.length, 0);
    assert.equal(second.length, 1);
    assert.equal(second[0].source, 'watcher');
    assert.equal(second[0].path, configPath);
    assert.equal(second[0].revision, expected.revision);
    assert.equal(second[0].validation.valid, true);
    assert.equal(second[0].config.customEnv.W8_VALID_GENERATION, 'current');
    assert.equal(process.env.W8_VALID_GENERATION, 'current');
    assert.equal(second[0].reload.processEnv.reloaded, true);
    assert.equal(second[0].reload.memory.reloaded, true);
    assert.equal(second[0].reload.memory.scheduler, 'stopped');
    stopPilotDeckConfigWatcher();
    replace('after-stop');
    await delay(350);
    assert.equal(second.length, 1);
    assert.equal(process.env.W8_VALID_GENERATION, 'current');
    fs.writeFileSync(path.join(root, 'config-valid-generation.json'), JSON.stringify({timeline,
      first, second, actualRuntime: process.version, heldBoundary: 'fs/promises.realpath return',
      originalReload: true, realFsWatch: true, atomicReplacement: true,
      finalEnvironment: process.env.W8_VALID_GENERATION,
      limit: 'Path acquisition is held, not synchronous configuration-content reading or an admitted asynchronous subsystem reload.'}, null, 2));
  } finally {
    release.resolve();
    stopPilotDeckConfigWatcher();
    fsPromises.realpath = originalRealpath;
    clearInterval(keepAlive);
    delete process.env.W8_VALID_GENERATION;
  }
});
