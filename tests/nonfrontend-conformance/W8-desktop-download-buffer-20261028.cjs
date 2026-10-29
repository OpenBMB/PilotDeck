const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {app} = require('electron');
const {CancellationToken} = require('electron-updater');
const {getNetSession} = require('electron-updater/out/electronHttpExecutor');

const root = process.env.W8_ELECTRON_ROOT;
app.setPath('userData', path.join(root, 'profile'));
app.setPath('sessionData', path.join(root, 'session'));
app.commandLine.appendSwitch('disable-background-networking');
const timeline = [], requests = [], sockets = new Set(), responses = new Set();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate) {
  const deadline = Date.now() + 5000;
  while (!predicate()) {assert(Date.now() < deadline, 'Condition deadline'); await pause(10);}
}
let server, executor, failure = null;
const save = () => fs.writeFileSync(path.join(root, 'observation.json'), JSON.stringify({
  timeline, requests, failure, electron: process.versions.electron, node: process.versions.node,
}, null, 2));
const watchdog = setTimeout(() => {
  failure = 'Fixture watchdog elapsed'; save();
  for (const socket of sockets) socket.destroy();
  server?.close(); app.exit(1);
}, 20000);
const size = file => fs.existsSync(file) ? fs.statSync(file).size : 0;
const owned = () => ({requests: executor.requests.size, gates: executor.gates.size,
  paused: executor.paused, downloading: executor.downloading});
const empty = () => assert.deepEqual(owned(), {requests: 0, gates: 0, paused: false, downloading: false});

async function run() {
  await app.whenReady();
  const body = Buffer.alloc(1024 * 1024, 0x61);
  server = http.createServer((request, response) => {
    requests.push(request.url); responses.add(response);
    response.writeHead(200, {'Content-Type': 'application/octet-stream', 'Content-Length': body.length});
    let offset = 0;
    const interval = setInterval(() => {
      if (offset === body.length) {clearInterval(interval); response.end(); return;}
      response.write(body.subarray(offset, offset + 32768)); offset += 32768;
    }, 10);
    response.on('close', () => {clearInterval(interval); responses.delete(response);});
  });
  server.on('connection', socket => {sockets.add(socket); socket.on('close', () => sockets.delete(socket));});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  timeline.push({type: 'listening', origin});
  const {installUpdateDownloadControl} = require(path.join(root, 'dist/updateDownload.js'));
  const updater = new EventEmitter();
  executor = installUpdateDownloadControl(updater);
  assert.equal(updater.httpExecutor, executor);
  await getNetSession().setProxy({mode: 'direct'});
  const download = (route, file, token) => executor.download(new URL(`${origin}/${route}`), file, {cancellationToken: token});
  const pendingGate = () => [...executor.gates].find(gate => gate.pending !== null);
  executor.pause();
  const first = path.join(root, 'first.bin');
  let settled = false;
  const task = download('resume', first, new CancellationToken()).then(value => {settled = true; return value;});
  await until(() => pendingGate());
  const held = pendingGate();
  assert.equal(executor.requests.size, 1); assert.equal(executor.gates.size, 1);
  assert(held.pending.chunk.byteLength > 0); assert.equal(size(first), 0);
  const heldChunkBytes = held.pending.chunk.byteLength;
  await pause(180); assert.equal(size(first), 0); assert.equal(settled, false);
  assert.equal(pendingGate(), held);
  timeline.push({type: 'paused-buffer-held', heldMs: 180, fileBytes: size(first), heldChunkBytes, owned: owned()});
  executor.resume(); executor.resume(); await task;
  assert.deepEqual(fs.readFileSync(first), body); assert.equal(requests.length, 1); empty();
  assert.equal(held.pending, null);
  timeline.push({type: 'resumed-same-request-complete', bytes: size(first), owned: owned()});

  executor.pause();
  const canceledFile = path.join(root, 'canceled.bin'), token = new CancellationToken();
  const canceled = download('cancel', canceledFile, token).then(() => ({ok: true}), error => ({ok: false, error: error.message}));
  await until(() => pendingGate());
  const canceledGate = pendingGate();
  assert.equal(size(canceledFile), 0); assert.equal(executor.requests.size, 1);
  token.cancel();
  const outcome = await canceled; assert.equal(outcome.ok, false);
  await until(() => responses.size === 0); empty();
  assert.equal(canceledGate.pending, null); assert.equal(canceledGate.destroyed, true);
  const canceledBytes = size(canceledFile); await pause(180);
  assert.equal(size(canceledFile), canceledBytes);
  timeline.push({type: 'cancel-releases-buffer-and-peer', ...outcome, canceledBytes, stableMs: 180,
    pending: canceledGate.pending, destroyed: canceledGate.destroyed, owned: owned()});

  const after = path.join(root, 'after.bin');
  await download('after', after, new CancellationToken());
  assert.deepEqual(fs.readFileSync(after), body); empty();
  assert.deepEqual(requests, ['/resume', '/cancel', '/after']);
  timeline.push({type: 'same-executor-reused', bytes: size(after), owned: owned()});
  await getNetSession().closeAllConnections();
  for (const socket of sockets) socket.destroy();
  await new Promise(resolve => server.close(resolve));
  await until(() => sockets.size === 0);
  timeline.push({type: 'complete', sockets: sockets.size, responses: responses.size,
    scope: 'Original installUpdateDownloadControl/PausableUpdateHttpExecutor/DownloadGate with default real Electron transport; EventEmitter updater shell, raw fixture bytes, no digest options/computation, no native updater cache/install or full main.'});
}
run().then(() => {clearTimeout(watchdog); save(); app.quit();})
  .catch(async error => {
    clearTimeout(watchdog); failure = error.stack; save(); console.error(error);
    await getNetSession().closeAllConnections();
    for (const socket of sockets) socket.destroy();
    server?.close(); app.exit(1);
  });
