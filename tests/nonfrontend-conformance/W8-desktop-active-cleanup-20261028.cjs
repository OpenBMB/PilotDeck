const {app, BrowserWindow} = require('electron');
const electron = require('electron');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = process.env.W8_RECEIPT_ROOT;
const scopes = [], timeline = [];
let held = false, completed = false, failure;
const save = () => fs.writeFileSync(path.join(root, 'observation.json'), JSON.stringify({
  pid: process.pid, electron: process.versions.electron, node: process.version, scopes, timeline, held, completed,
  failure: failure || null}, null, 2));
const record = type => {timeline.push({type, at: new Date().toISOString()}); save();};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate, label) {
  const deadline = Date.now() + 70000;
  while (!(await predicate())) {
    assert(Date.now() < deadline, label);
    await pause(30);
  }
}
app.setPath('userData', path.join(root, 'profile'));
const load = Module._load;
Module._load = function(id, parent, ...rest) {
  if (id === 'electron') return new Proxy(electron, {get(target, key) {
    if (key === 'dialog') return new Proxy(target.dialog, {get(dialog, method) {
      if (method === 'showMessageBox') return async () => ({response: 1});
      if (method === 'showErrorBox') return (title, message) => {throw Error(`${title}: ${message}`);};
      return dialog[method];
    }});
    return target[key];
  }});
  const result = load.call(this, id, parent, ...rest);
  if (path.basename(id) !== 'processTree.js') return result;
  return {...result,
    spawnManaged(...args) {
      const child = result.spawnManaged(...args);
      const {KEY} = require(path.join(process.env.W8_SOURCE_ROOT, 'ui/server/utils/processScope.cjs'));
      scopes.push({pid: child.pid, argv: args[1], scope: child[KEY]});
      save();
      return child;
    },
    async stopProcessTree(...args) {
      if (!held) {
        held = true;
        const child = args[0];
        const scope = scopes.find(row => row.pid === child.pid);
        assert(scope);
        assert.equal(child.exitCode, null);
        assert.equal(fs.existsSync(scope.scope.directory), true);
        record('cleanup-entry-held');
        fs.writeFileSync(path.join(root, 'held.json'), JSON.stringify({mainPid: process.pid, childPid: child.pid, scope}, null, 2));
        await until(() => fs.existsSync(path.join(root, 'release')), 'external cleanup gate release');
        assert.equal(child.exitCode, null);
        assert.equal(fs.existsSync(scope.scope.directory), true);
        record('cleanup-entry-released');
      }
      const value = await result.stopProcessTree(...args);
      record('original-process-tree-stop-completed');
      return value;
    },
  };
};
function fail(error) {
  failure = error.stack || String(error);
  save();
  app.exit(1);
}
process.on('uncaughtException', fail);
process.on('unhandledRejection', fail);
require('./dist/main.js');
app.on('will-quit', () => {
  assert.equal(completed, true);
  assert.equal(held, true);
  assert(timeline.some(row => row.type === 'cleanup-entry-released'));
  for (const row of scopes) {
    assert.equal(fs.existsSync(row.scope.directory), false);
    assert.throws(() => process.kill(row.pid, 0), error => error.code === 'ESRCH');
  }
  record('will-quit-after-all-scopes-retired');
});
app.whenReady().then(async () => {
  let info;
  await until(async () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window || window.webContents.isLoading()) return false;
    info = await window.webContents.executeJavaScript('window.pilotdeckDesktop?.getRuntimeInfo()');
    return info?.gateway?.state === 'ready';
  }, 'original Desktop main/preload Web and Gateway ready');
  assert.equal(scopes.length, 2);
  const ports = {web: `http://127.0.0.1:${info.serverPort}`, gateway: `http://127.0.0.1:${info.gatewayPort}`};
  for (const url of Object.values(ports)) assert.equal((await fetch(url + '/health')).status, 200);
  fs.writeFileSync(path.join(root, 'ports.json'), JSON.stringify(ports));
  record('ready-before-quit');
  completed = true;
  app.quit();
}).catch(fail);
