import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import express from '../../ui/node_modules/express/index.js';
import {createWebHttpRequestOwner} from '../../ui/server/services/webHttpRequestOwner.js';
import {bindModuleRequestAbort} from '../../ui/server/module-request-abort.js';
import {createKnowledgeCoreRouter} from '../../ui/server/routes/knowledge-core.js';

function gate() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}

test('W8 Knowledge HTTP shutdown closes connected response after original discovery finally', async () => {
  const entered = gate(), cleaning = gate(), finish = gate(), closed = gate();
  const timeline = [];
  let hold = false;
  const catalog = {api_protocol: 'knowledge-core/v1', modules: {spaces: false}, operations: {}};
  const app = express(), owner = createWebHttpRequestOwner(app);
  app.use((req, res, next) => {req.user = {id: 'local'}; req.moduleRequestSignal = bindModuleRequestAbort(req, res); next();});
  app.use('/km', createKnowledgeCoreRouter({loadConfig: () => ({modules: {knowledge: {
    enabled: true, contract: 'knowledge-core/v1', endpoint: 'http://controlled-knowledge', pilotDeckUserId: 'local',
  }}}), fetchImpl: async (url, {signal}) => {
    assert.equal(String(url), 'http://controlled-knowledge/api/km/config');
    if (!hold) return Response.json(catalog);
    entered.resolve();
    try {
      if (!signal.aborted) await new Promise(resolve => signal.addEventListener('abort', resolve, {once: true}));
      timeline.push('upstream-abort');
    } finally {
      timeline.push('finally-enter'); cleaning.resolve(); await finish.promise; timeline.push('finally-complete');
    }
    throw signal.reason;
  }}));
  owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const normal = await fetch(`http://127.0.0.1:${server.address().port}/km/configuration`);
  assert.equal(normal.status, 200); assert.deepEqual(await normal.json(), catalog);
  hold = true;
  const request = http.get({host: '127.0.0.1', port: server.address().port, path: '/km/configuration'});
  request.on('error', () => {});
  request.once('close', () => {timeline.push('client-close'); closed.resolve();});
  let draining, drained = false, failure, beforeFixtureCleanup;
  try {
    await entered.promise;
    draining = owner.disposeAsync(); draining.then(() => {drained = true; timeline.push('http-drained');});
    await cleaning.promise; await new Promise(setImmediate);
    assert.equal(request.destroyed, false);
    assert.equal(drained, false, 'original discovery finally must remain owned');
    finish.resolve();
    await Promise.race([draining, delay(250)]);
    beforeFixtureCleanup = {drained, clientDestroyed: request.destroyed, timeline: [...timeline]};
    assert.equal(drained, true, 'aborted Knowledge route must close response lease after handler settles');
    await closed.promise;
    assert(timeline.indexOf('finally-complete') < timeline.indexOf('http-drained'));
  } catch (error) {failure = error.stack; throw error;}
  finally {
    finish.resolve(); request.destroy(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'knowledge-http-shutdown.json'), JSON.stringify({timeline,
      drained, beforeFixtureCleanup, normalConfiguration: {status: normal.status, catalog}, failure: failure ?? null, scope: 'Original Express owner/module abort/Knowledge router and original discovery with controlled held fetch. Real local HTTP client, no external service/provider or native profile.'}, null, 2));
  }
});
