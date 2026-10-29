const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {app} = require('electron');
const {getNetSession} = require('electron-updater/out/electronHttpExecutor');

const root = process.env.W8_ELECTRON_ROOT;
app.setPath('userData', path.join(root, 'profile'));
app.setPath('sessionData', path.join(root, 'session'));
app.commandLine.appendSwitch('disable-background-networking');
const timeline = [], requests = [], sockets = new Set();
const gate = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let server, session, failure = null;
const save = () => fs.writeFileSync(path.join(root, 'observation.json'), JSON.stringify({
  electron: process.versions.electron, node: process.versions.node,
  timeline, requests, failure,
}, null, 2));
const watchdog = setTimeout(() => {
  failure = 'Fixture watchdog elapsed'; save();
  for (const socket of sockets) socket.destroy();
  server?.close(); app.exit(1);
}, 20000);

async function run() {
  await app.whenReady();
  const partial = gate(), aborted = gate(), abortClosed = gate();
  server = http.createServer((request, response) => {
    requests.push({url: request.url, accept: request.headers.accept});
    if (request.url === '/complete') {
      response.setHeader('Content-Type', 'application/json');
      response.end('{"ok":true}'); return;
    }
    response.writeHead(200, {'Content-Type': 'application/json', 'Content-Length': '1000'});
    response.write('{"incomplete":');
    if (request.url === '/partial') partial.resolve(response);
    else if (request.url === '/abort') {
      response.on('close', () => abortClosed.resolve());
      aborted.resolve(response);
    } else assert.fail(`Unexpected local request ${request.url}`);
  });
  server.on('connection', socket => {sockets.add(socket); socket.on('close', () => sockets.delete(socket));});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  timeline.push({type: 'listening', origin});
  const {createUpdateNetwork} = require(path.join(root, 'dist/updateNetwork.js'));
  session = getNetSession();
  const network = createUpdateNetwork(session, () => undefined, {});
  await network.prepare();
  let settled = false;
  const fetching = network.fetch(`${origin}/partial`, {headers: {Accept: 'application/json'}})
    .then(value => {settled = true; return {ok: true, status: value.status};},
      error => {settled = true; return {ok: false, error: error.message};});
  const response = await partial.promise;
  await pause(180);
  assert.equal(settled, false);
  timeline.push({type: 'partial-body-held', heldMs: 180, settled});
  response.destroy();
  const truncated = await fetching;
  assert.equal(truncated.ok, false, JSON.stringify(truncated));
  assert.equal(requests.filter(row => row.url === '/partial').length, 1);
  timeline.push({type: 'partial-body-rejected', ...truncated});

  const complete = await network.fetch(`${origin}/complete`);
  assert.equal(complete.status, 200); assert.deepEqual(await complete.json(), {ok: true});
  timeline.push({type: 'subsequent-complete-response', status: complete.status});

  const controller = new AbortController();
  let abortSettled = false;
  const canceling = network.fetch(`${origin}/abort`, {signal: controller.signal})
    .then(value => {abortSettled = true; return {ok: true, status: value.status};},
      error => {abortSettled = true; return {ok: false, error: error.message};});
  await aborted.promise; await pause(80); assert.equal(abortSettled, false);
  controller.abort();
  const canceled = await canceling;
  assert.equal(canceled.ok, false); await abortClosed.promise;
  timeline.push({type: 'active-body-aborted-peer-closed', ...canceled});
  await assert.rejects(network.fetch(`${origin}/preadmission`, {signal: controller.signal}));
  assert.deepEqual(requests.map(row => row.url), ['/partial', '/complete', '/abort']);
  assert.equal(requests[0].accept, 'application/json');
  timeline.push({type: 'preaborted-no-request', count: requests.length});
  await session.closeAllConnections();
  for (const socket of sockets) socket.destroy();
  await new Promise(resolve => server.close(resolve));
  timeline.push({type: 'complete', remainingSockets: sockets.size,
    scope: 'Original createUpdateNetwork and default ElectronHttpExecutor over real loopback HTTP. No full main, updater install, remote release, native packaging or producer-finally acknowledgement.'});
}

run().then(() => {clearTimeout(watchdog); save(); app.quit();})
  .catch(async error => {
    clearTimeout(watchdog); failure = error.stack; save(); console.error(error);
    await session?.closeAllConnections();
    for (const socket of sockets) socket.destroy();
    server?.close(); app.exit(1);
  });
