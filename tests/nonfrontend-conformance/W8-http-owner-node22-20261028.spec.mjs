import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import express from '../../ui/node_modules/express/index.js';
import {createWebHttpRequestOwner} from '../../ui/server/services/webHttpRequestOwner.js';

function gate() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}

test('W8 Node22 HTTP owner cancels connected requests and retains parameter and dynamic async tails', async () => {
  assert.equal(process.version, 'v22.23.1');
  const app = express(), owner = createWebHttpRequestOwner(app), router = express.Router();
  const parameterRelease = gate(), routeRelease = gate(), held = gate(), cancelled = gate(), cleanupRelease = gate();
  const timeline = [];
  let originalSignal, clientClosed = false;
  router.param('id', async (req, res, next, value) => {
    assert.equal(value, 'original'); next(); await parameterRelease.promise; timeline.push('parameter-settled');
  });
  app.use('/nested', router); owner.trackHandlers();
  router.get('/:id', async (req, res) => {res.end(req.params.id); await routeRelease.promise; timeline.push('route-settled');});
  app.get('/connected', async (req, res) => {
    originalSignal = req.webHttpRequestSignal; held.resolve();
    try {
      await new Promise(resolve => originalSignal.addEventListener('abort', resolve, {once: true}));
      timeline.push('upstream-aborted'); cancelled.resolve();
    } finally {await cleanupRelease.promise; res.destroy(); timeline.push('cleanup-settled');}
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const client = http.request({host: '127.0.0.1', port, path: '/connected'});
  client.on('error', () => {}); client.on('close', () => {clientClosed = true;});
  let draining;
  try {
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/nested/original`)).text(), 'original');
    client.end(); await held.promise;
    let drained = false;
    draining = owner.disposeAsync(); assert.equal(owner.disposeAsync(), draining);
    draining.then(() => {drained = true;});
    await cancelled.promise; await new Promise(setImmediate);
    assert.equal(originalSignal.aborted, true); assert.equal(clientClosed, false); assert.equal(drained, false);
    assert.equal((await fetch(`http://127.0.0.1:${port}/nested/rejected`)).status, 503);
    cleanupRelease.resolve(); await new Promise(setImmediate);
    assert.equal(drained, false, 'response close cannot release original parameter/route Promises');
    parameterRelease.resolve(); await new Promise(setImmediate);
    assert.equal(drained, false, 'dynamic route tail remains independently owned');
    routeRelease.resolve(); await draining;
    assert.deepEqual(timeline, ['upstream-aborted', 'cleanup-settled', 'parameter-settled', 'route-settled']);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'http-owner-node22.json'), JSON.stringify({
      runtime: process.version, timeline, signalAborted: originalSignal.aborted,
      scope: 'Actual Node22.23.1/Express/original HTTP owner with connected real client, original param and post-scan dynamic route. Controlled local handler cleanup; no DB/module router/Web process/remote producer proof.'}, null, 2));
  } finally {
    parameterRelease.resolve(); routeRelease.resolve(); cleanupRelease.resolve(); client.destroy();
    await (draining ?? owner.disposeAsync());
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});
