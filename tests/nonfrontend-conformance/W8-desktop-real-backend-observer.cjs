const { app, BrowserWindow } = require('electron');
const electron = require('electron');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const root = process.env.W8_RECEIPT_ROOT;
const observations = [], scopes = [];
let passed = false;
let failed = false;
let startupConfigOriginal;
app.setPath('userData', path.join(root, 'profile'));
const load = Module._load;
Module._load = function (id, parent, ...rest) {
  if (id === 'electron') return new Proxy(electron, { get(target, key) {
    if (key === 'dialog') return new Proxy(target.dialog, { get(dialog, method) {
      if (method === 'showMessageBox') return async () => ({ response: 1 });
      if (method === 'showErrorBox') return (title, message) => { throw Error(`${title}: ${message}`); };
      return dialog[method];
    } });
    return target[key];
  } });
  const result = load.call(this, id, parent, ...rest);
  if (path.basename(id) === 'processTree.js') return { ...result, spawnManaged(...args) {
    const child = result.spawnManaged(...args);
    if (process.env.W8_DESKTOP_SCENARIO === 'gateway-retry' && args[1].at(-1) === 'server/index.js') {
      const emit = child.emit;
      child.emit = function (event, message, ...rest) {
        if (event === 'message' && message?.type === 'pilotdeck:retry-gateway') {
          setTimeout(() => emit.call(this, event, message, ...rest), 250);
          return true;
        }
        return emit.call(this, event, message, ...rest);
      };
    }
    const scope = child[require(path.join(process.env.W8_SOURCE_ROOT, 'ui/server/utils/processScope.cjs')).KEY];
    scopes.push({ pid: child.pid, argv: args[1], scope });
    fs.writeFileSync(path.join(root, 'scopes.json'), JSON.stringify(scopes, null, 2));
    if (process.env.W8_DESKTOP_SCENARIO === 'configuration-startup-recovery'
      && args[1].at(-1) === 'server' && startupConfigOriginal === undefined) {
      const configPath = process.env.PILOTDECK_CONFIG_PATH;
      startupConfigOriginal = fs.readFileSync(configPath, 'utf8');
      fs.writeFileSync(configPath + '.fixture-next', '[');
      fs.renameSync(configPath + '.fixture-next', configPath);
      record('invalid configuration written at first Gateway spawn', { pid: child.pid });
    }
    return child;
  } };
  return result;
};
function record(label, value) {
  observations.push({ at: new Date().toISOString(), label, value });
  fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function runtimeInfo(window) {
  let timer;
  try {
    return await Promise.race([
      window.webContents.executeJavaScript('window.pilotdeckDesktop?.getRuntimeInfo()'),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Runtime IPC observation exceeded 2s')), 2000); }),
    ]);
  } finally { clearTimeout(timer); }
}
async function until(callback, label) {
  const deadline = Date.now() + 90000;
  let last;
  while (Date.now() < deadline) {
    try { const value = await callback(); if (value) { record(label, value); return value; } }
    catch (error) { last = error.message; }
    await pause(100);
  }
  throw Error(`Timed out ${label}: ${last}`);
}
function fail(error) { failed = true; record('failure', error.stack); app.quit(); }
process.on('uncaughtException', fail);
process.on('unhandledRejection', fail);
require('./dist/main.js');
app.on('will-quit', () => {
  if (failed) { app.exit(1); return; }
  assert.equal(passed, true);
  for (const item of scopes) assert.equal(fs.existsSync(item.scope.directory), false, 'owned scope removed');
  record('will-quit scope removal', scopes);
});
app.whenReady().then(async () => {
  if (process.env.W8_DESKTOP_SCENARIO === 'configuration-startup-recovery') {
    const info = await until(async () => {
      const window = BrowserWindow.getAllWindows()[0];
      if (!window || window.webContents.isLoading()) return;
      const value = await runtimeInfo(window);
      return value?.serverPort && value;
    }, 'actual desktop IPC exposes Web during startup invalidation');
    const web = `http://127.0.0.1:${info.serverPort}`;
    const gateway = `http://127.0.0.1:${info.gatewayPort}`;
    fs.writeFileSync(path.join(root, 'ports.json'), JSON.stringify({ web, gateway }));
    const first = scopes.find(item => item.argv.at(-1) === 'server');
    assert.ok(first);
    assert.equal(typeof startupConfigOriginal, 'string');
    await until(async () => {
      const value = await (await fetch(web + '/api/user/runtime-status')).json();
      return value.configuration?.state === 'invalid' && value.gateway?.state === 'stopped' && value;
    }, 'invalid configuration retires starting Gateway');
    assert.equal((await fetch(web + '/health')).status, 200);
    await assert.rejects(fetch(gateway + '/health', { signal: AbortSignal.timeout(1000) }));
    assert.equal(fs.existsSync(first.scope.directory), false);
    const identities = require(path.join(process.env.W8_SOURCE_ROOT, 'ui/server/utils/processIdentity.cjs'));
    assert.equal(identities.getProcessIdentity(first.pid), undefined);
    assert.equal((await fetch(web + '/api/user/runtime/gateway/retry', { method: 'POST' })).status, 409);
    assert.equal(scopes.length, 2);
    const configPath = process.env.PILOTDECK_CONFIG_PATH;
    fs.writeFileSync(configPath + '.fixture-next', startupConfigOriginal);
    fs.renameSync(configPath + '.fixture-next', configPath);
    await until(async () => {
      const value = await (await fetch(web + '/api/user/runtime-status')).json();
      return value.configuration?.state === 'ready' && value.gateway?.state === 'ready' && value;
    }, 'restored startup configuration starts one ready Gateway');
    assert.equal(scopes.length, 3);
    assert.equal((await fetch(gateway + '/health')).status, 200);
    assert.equal((await runtimeInfo(BrowserWindow.getAllWindows()[0])).gateway.state, 'ready');
    assert.equal(fs.readFileSync(configPath, 'utf8'), startupConfigOriginal);
    record('startup configuration recovery completed', { first, replacement: scopes.at(-1), scopes: scopes.length });
    passed = true;
    app.quit();
    return;
  }
  const info = await until(async () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window || window.webContents.isLoading()) return;
    const value = await runtimeInfo(window);
    return value?.gateway?.state === 'ready' && value;
  }, 'actual desktop IPC reports Gateway ready');
  const web = `http://127.0.0.1:${info.serverPort}`;
  const gateway = `http://127.0.0.1:${info.gatewayPort}`;
  const health = await (await fetch(web + '/health')).json();
  assert.equal(health.status, 'ok');
  assert.equal((await fetch(gateway + '/health')).status, 200);
  const status = await (await fetch(web + '/api/user/runtime-status')).json();
  assert.equal(status.gateway.state, 'ready');
  record('real Web and Gateway health', { info, health, status });
  fs.writeFileSync(path.join(root, 'ports.json'), JSON.stringify({ web, gateway }));
  assert.equal(scopes.length, 2);
  if (process.env.W8_DESKTOP_SCENARIO === 'gateway-retry') {
    const identities = require(path.join(process.env.W8_SOURCE_ROOT, 'ui/server/utils/processIdentity.cjs'));
    const first = scopes.find(item => item.argv.at(-1) === 'server');
    const registration = JSON.parse(fs.readFileSync(first.scope.file, 'utf8'));
    const rows = identities.listProcesses();
    assert.ok(identities.sameProcess(registration.identity, rows.find(row => row.pid === first.pid)));
    const workers = rows.filter(row => row.parent === first.pid && row.group === first.pid && !row.zombie);
    assert.equal(workers.length, 1);
    const worker = workers[0];
    const command = execFileSync('ps', ['-p', String(worker.pid), '-o', 'command='], { encoding: 'utf8' }).trim();
    assert.equal(command, [process.env.PILOTDECK_DESKTOP_NODE, ...first.argv].join(' '));
    assert.ok(identities.sameProcess(worker, identities.getProcessIdentity(worker.pid)));
    record('verified task Gateway worker receives SIGTERM', { worker, command, guardian: first.pid });
    process.kill(worker.pid, 'SIGTERM');
    await until(async () => {
      const value = await (await fetch(web + '/api/user/runtime-status')).json();
      return value.gateway?.state === 'error' && value;
    }, 'Web reports actual desktop Gateway exit');
    const retry = await fetch(web + '/api/user/runtime/gateway/retry', { method: 'POST' });
    assert.equal(retry.status, 202);
    record('retry accepted', { status: retry.status });
    const second = await until(async () => {
      const value = await (await fetch(web + '/api/user/runtime-status')).json();
      return scopes.length >= 3 && value.gateway?.state === 'ready' && value;
    }, 'Web reports replacement desktop Gateway ready');
    assert.equal(scopes.length, 3, 'one explicit retry must create exactly one replacement');
    const replacementInfo = await runtimeInfo(BrowserWindow.getAllWindows()[0]);
    assert.equal(replacementInfo.gateway.state, 'ready');
    assert.equal(fs.existsSync(first.scope.directory), false, 'old scope removed before replacement ready');
    assert.equal(identities.getProcessIdentity(worker.pid), undefined);
    assert.equal(identities.getProcessIdentity(first.pid), undefined);
    const replacement = scopes.at(-1);
    assert.notEqual(replacement.pid, first.pid);
    assert.notEqual(replacement.scope.directory, first.scope.directory);
    assert.equal((await fetch(gateway + '/health')).status, 200);
    assert.equal((await (await fetch(web + '/api/user/runtime-status')).json()).gateway.state, 'ready');
    record('old scope released and replacement health ready', { first, replacement, status: second, info: replacementInfo });
  }
  if (process.env.W8_DESKTOP_SCENARIO === 'configuration-recovery') {
    const identities = require(path.join(process.env.W8_SOURCE_ROOT, 'ui/server/utils/processIdentity.cjs'));
    const first = scopes.find(item => item.argv.at(-1) === 'server');
    const configPath = process.env.PILOTDECK_CONFIG_PATH;
    const original = fs.readFileSync(configPath, 'utf8');
    const replaceConfig = text => {
      fs.writeFileSync(configPath + '.fixture-next', text);
      fs.renameSync(configPath + '.fixture-next', configPath);
    };
    try {
      replaceConfig('[');
      await until(async () => {
        const value = await (await fetch(web + '/api/user/runtime-status')).json();
        return value.configuration?.state === 'invalid' && value.gateway?.state === 'stopped' && value;
      }, 'invalid private configuration stops desktop Gateway');
      assert.equal((await fetch(web + '/health')).status, 200);
      await assert.rejects(fetch(gateway + '/health', { signal: AbortSignal.timeout(1000) }));
      assert.equal(fs.existsSync(first.scope.directory), false);
      assert.equal(identities.getProcessIdentity(first.pid), undefined);
      const retry = await fetch(web + '/api/user/runtime/gateway/retry', { method: 'POST' });
      assert.equal(retry.status, 409);
      assert.equal(scopes.length, 2, 'invalid configuration must not start another Gateway');
      record('invalid retry refused without replacement', { status: retry.status, scopes: scopes.length });
      replaceConfig(original);
      const recovered = await until(async () => {
        const value = await (await fetch(web + '/api/user/runtime-status')).json();
        return value.configuration?.state === 'ready' && value.gateway?.state === 'ready' && value;
      }, 'restored private configuration restarts desktop Gateway');
      assert.equal(scopes.length, 3);
      assert.equal((await fetch(gateway + '/health')).status, 200);
      assert.equal((await runtimeInfo(BrowserWindow.getAllWindows()[0])).gateway.state, 'ready');
      assert.equal(fs.readFileSync(configPath, 'utf8'), original);
      record('configuration recovery one replacement ready', { status: recovered, scopes: scopes.length });
    } finally {
      if (fs.readFileSync(configPath, 'utf8') !== original) replaceConfig(original);
    }
  }
  passed = true;
  app.quit();
});
