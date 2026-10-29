const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {app, BrowserWindow, ipcMain} = require('electron');

const root = process.env.W8_ELECTRON_ROOT;
app.setPath('userData', path.join(root, 'profile'));
app.setPath('sessionData', path.join(root, 'session'));
app.commandLine.appendSwitch('disable-background-networking');
const timeline = [];
const checkpoint = type => {timeline.push({type}); fs.writeFileSync(path.join(root, 'progress.json'), JSON.stringify(timeline, null, 2));};
const watchdog = setTimeout(() => {
  fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({timeline, failure: 'Fixture watchdog elapsed'}, null, 2));
  window?.destroy(); server?.close(); app.exit(1);
}, 18000);
let window, server;
const gate = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};
async function run() {
  await app.whenReady();
  checkpoint('app-ready');
  server = http.createServer((_request, response) => {
    response.setHeader('Content-Type', 'text/html');
    response.end('<!doctype html><html><body><input type="file" data-pilotdeck-file-picker="original-files"></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  ipcMain.on('pilotdeck:get-appearance', event => {event.returnValue = {language: 'en', themeMode: 'light'};});
  ipcMain.on('pilotdeck:get-window-state', event => {event.returnValue = {maximized: false, fullscreen: false};});
  window = new BrowserWindow({show: false, width: 640, height: 480,
    webPreferences: {preload: path.join(root, 'dist/preload.js'), contextIsolation: true, sandbox: false, nodeIntegration: false}});
  window.webContents.on('console-message', (_event, level, message) => console.error('renderer', level, message));
  window.webContents.on('preload-error', (_event, preloadPath, error) => console.error('preload-error', preloadPath, error));
  const {createFilePicker, assignSelectedFiles} = require(path.join(root, 'dist/filePicker.js'));
  const firstDialog = gate(), firstAdmitted = gate(), firstSettled = gate();
  let dialogs = 0, assignments = 0;
  const picker = createFilePicker({defaults: {images: root, files: root, directory: root}, chinese: () => false,
    showDialog: async (_owner, options) => {
      dialogs += 1; timeline.push({type: 'dialog-admitted', number: dialogs, options});
      if (dialogs === 1) {firstAdmitted.resolve(); return firstDialog.promise;}
      if (dialogs === 2) return {canceled: true, filePaths: []};
      return {canceled: false, filePaths: [path.join(root, 'selected.txt')]};
    },
    assign: async (...args) => {assignments += 1; await assignSelectedFiles(...args);}});
  const calls = [];
  const pickFiles = async (owner, request) => {
    const call = {request: structuredClone(request), senderId: owner.webContents.id,
      frameUrl: owner.webContents.mainFrame.url};
    calls.push(call);
    try {call.result = await picker(owner, request); return call.result;}
    catch (error) {call.error = {name: error.name, message: error.message}; throw error;}
    finally {if (calls.indexOf(call) === 0) firstSettled.resolve();}
  };
  require(path.join(root, 'original-handler.cjs'))({mainWindow: window, pickFiles, updateOrigin: origin});
  await window.loadURL(`${origin}/first`);
  checkpoint('first-loaded');
  const api = await window.webContents.executeJavaScript('({api:typeof window.pilotdeckDesktop,pick:typeof window.pilotdeckDesktop?.pickFiles})');
  timeline.push({type: 'api-loaded', api}); assert.equal(api.pick, 'function');
  const duplicate = window.webContents.executeJavaScript(`
    window.request = {inputId:'original-files',accept:'.txt',multiple:false,directory:false};
    window.first = window.pilotdeckDesktop.pickFiles(window.request);
    window.request.accept = '.mutated-after-send';
    window.pilotdeckDesktop.pickFiles({inputId:'original-files',accept:'.txt',multiple:false,directory:false});
  `);
  void duplicate.catch(error => {firstAdmitted.resolve(); timeline.push({type: 'renderer-error', error: error.message});});
  await firstAdmitted.promise;
  checkpoint('first-admitted');
  assert.equal(await duplicate, 'busy'); assert.equal(dialogs, 1); assert.equal(assignments, 0);
  assert.equal(calls[0].request.accept, '.txt');
  timeline.push({type: 'duplicate-refused', dialogs, assignments, calls: structuredClone(calls)});
  await window.loadURL(`${origin}/replacement`);
  checkpoint('replacement-loaded');
  firstDialog.resolve({canceled: false, filePaths: [path.join(root, 'selected.txt')]});
  await firstSettled.promise;
  assert.equal(calls[0].result, 'canceled'); assert.equal(assignments, 0);
  timeline.push({type: 'retired-document-canceled', result: calls[0].result, assignments});
  const invalid = await window.webContents.executeJavaScript(`window.pilotdeckDesktop.pickFiles({inputId:'bad input',accept:'.txt',multiple:false,directory:false})
    .then(value=>({value}),error=>({name:error.name,message:error.message}));`);
  assert.match(invalid.message, /Invalid file picker request/); assert.equal(dialogs, 1);
  const canceled = await window.webContents.executeJavaScript(`window.pilotdeckDesktop.pickFiles({inputId:'original-files',accept:'.txt',multiple:false,directory:false})`);
  assert.equal(canceled, 'canceled'); assert.equal(assignments, 0);
  const selected = await window.webContents.executeJavaScript(`window.pilotdeckDesktop.pickFiles({inputId:'original-files',accept:'.txt',multiple:false,directory:false})`);
  assert.equal(selected, 'selected'); assert.equal(assignments, 1); assert.equal(dialogs, 3);
  const file = await window.webContents.executeJavaScript(`(async()=>{const files=document.querySelector('input[type=file]').files;
    return {length:files.length,name:files[0].name,text:await files[0].text()};})()`);
  assert.deepEqual(file, {length: 1, name: 'selected.txt', text: 'W8 private original IPC selection\n'});
  assert.equal(window.webContents.debugger.isAttached(), false);
  timeline.push({type: 'complete', calls, dialogs, assignments, invalid, canceled, selected, file,
    electron: process.versions.electron, node: process.versions.node,
    scope: 'Real Electron renderer/contextBridge/preload/main IPC, original sender guard and selected handler, original picker and Chromium file assignment. Controlled dialog results; no full main startup, native dialog or installed release.'});
}
run().then(async () => {
  clearTimeout(watchdog);
  window.destroy(); await new Promise(resolve => server.close(resolve));
  fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({timeline, failure: null}, null, 2));
  app.quit();
}).catch(async error => {
  clearTimeout(watchdog);
  fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({timeline, failure: error.stack}, null, 2));
  console.error(error); window?.destroy(); server?.close(); app.exit(1);
});
