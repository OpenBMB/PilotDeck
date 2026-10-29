import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {getPluginRuntimeOwnership} from '../../ui/server/utils/plugin-runtime-owner.js';
import {startPluginServer, stopAllPlugins, isPluginRunning, getPluginPort} from '../../ui/server/utils/plugin-process-manager.js';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate) {
  const deadline = Date.now() + 7500;
  while (!predicate()) {assert(Date.now() < deadline, 'Physical-child condition timed out'); await pause(10);}
}
const absent = pid => {try {process.kill(pid, 0); return false;} catch (error) {assert.equal(error.code, 'ESRCH'); return true;}};
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

test('W8 original plugin process manager joins real held startup exit and force-killed ready child', {timeout: 15000}, async () => {
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'plugin-physical-child');
  fs.mkdirSync(root);
  assert(process.env.HOME.startsWith(process.env.W8_ARTIFACT_ROOT));
  const timeline = [], children = [];
  let failure = null;
  const prepare = (name, mode) => {
    const directory = path.join(root, name); fs.mkdirSync(directory);
    fs.writeFileSync(path.join(directory, 'fixture.json'), JSON.stringify({name, mode}));
    fs.copyFileSync(new URL('./W8-plugin-physical-child-20261028-worker.mjs', import.meta.url), path.join(directory, 'server.mjs'));
    return directory;
  };
  try {
    const first = prepare('held-start', 'held-start');
    const starting = startPluginServer('held-start', first, 'server.mjs')
      .then(port => ({ok: true, port}), error => ({ok: false, error: error.message}));
    await until(() => fs.existsSync(path.join(first, 'started.json')));
    const initial = read(path.join(first, 'started.json')); children.push(initial);
    assert.equal(await (await fetch(`http://127.0.0.1:${initial.port}`)).text(), 'held-start');
    assert.equal(isPluginRunning('held-start'), true); assert.equal(getPluginPort('held-start'), null);
    let stopped = false;
    const stopping = stopAllPlugins().then(() => {stopped = true; timeline.push({type: 'held-stop-confirmed'});});
    await until(() => fs.existsSync(path.join(first, 'term.json')));
    assert.equal(read(path.join(first, 'term.json')).pid, initial.pid);
    assert.match((await starting).error, /startup cancelled by stop/);
    await pause(180);
    assert.equal(stopped, false); assert.equal(absent(initial.pid), false);
    assert.equal(isPluginRunning('held-start'), true); assert.equal(getPluginPort('held-start'), null);
    assert.equal(getPluginRuntimeOwnership().state, 'draining');
    assert.equal(await (await fetch(`http://127.0.0.1:${initial.port}`)).text(), 'held-start');
    const rejected = await startPluginServer('late-start', first, 'server.mjs').then(() => null, error => error.message);
    assert.match(rejected, /draining|stopping/);
    timeline.push({type: 'held-start-drain-retains-child', ...initial, heldMs: 180,
      pending: !stopped, inventoryRetained: true, lateStartRefusal: rejected, peerResponding: true});
    fs.writeFileSync(path.join(first, 'release'), 'release');
    await stopping;
    assert.equal(absent(initial.pid), true); assert.equal(isPluginRunning('held-start'), false);
    await assert.rejects(fetch(`http://127.0.0.1:${initial.port}`, {signal: AbortSignal.timeout(500)}));
    assert.equal(getPluginRuntimeOwnership().state, 'unclaimed');
    timeline.push({type: 'held-child-exited-before-release-ack', ...initial, pidAbsent: true, inventoryRemoved: true, owner: 'unclaimed'});

    const second = prepare('ready-force', 'ready-force');
    const port = await startPluginServer('ready-force', second, 'server.mjs');
    const ready = read(path.join(second, 'started.json')); children.push(ready);
    assert.equal(port, ready.port); assert.equal(getPluginPort('ready-force'), port);
    assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(), 'ready-force');
    let forceStopped = false;
    const startedAt = Date.now();
    const forceStop = stopAllPlugins().then(() => {forceStopped = true;});
    await until(() => fs.existsSync(path.join(second, 'term.json')));
    await pause(180);
    assert.equal(forceStopped, false); assert.equal(absent(ready.pid), false);
    assert.equal(isPluginRunning('ready-force'), true); assert.equal(getPluginPort('ready-force'), null);
    assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(), 'ready-force');
    timeline.push({type: 'sigterm-not-exit-ack', ...ready, heldMs: 180, stillAlive: true});
    await forceStop;
    const elapsedMs = Date.now() - startedAt;
    assert(elapsedMs >= 4500); assert.equal(absent(ready.pid), true);
    assert.equal(isPluginRunning('ready-force'), false); assert.equal(getPluginRuntimeOwnership().state, 'unclaimed');
    await assert.rejects(fetch(`http://127.0.0.1:${port}`, {signal: AbortSignal.timeout(500)}));
    timeline.push({type: 'original-force-timer-physical-exit', ...ready, elapsedMs, pidAbsent: true, inventoryRemoved: true, owner: 'unclaimed'});
  } catch (error) {failure = error.stack; throw error;}
  finally {
    for (const child of children) {if (!absent(child.pid)) process.kill(child.pid, 'SIGKILL');}
    await stopAllPlugins();
    fs.writeFileSync(path.join(root, 'observation.json'), JSON.stringify({timeline, children, failure,
      runtime: process.version, actualSpawn: true, originalTimers: true, originalOwnerDatabase: true,
      scope: 'Full original Web plugin process manager and SQLite runtime owner, real controlled Node child/HTTP endpoints. No mock spawn/kill/timers. No actual installed third-party plugin, cross-platform process tree or external deletion transaction.'}, null, 2));
  }
});
