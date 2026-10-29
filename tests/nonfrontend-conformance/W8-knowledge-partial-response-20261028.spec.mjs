import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import express from '../../ui/node_modules/express/index.js';
import {createWebHttpRequestOwner} from '../../ui/server/services/webHttpRequestOwner.js';
import {bindModuleRequestAbort} from '../../ui/server/module-request-abort.js';
import {createKnowledgeCoreRouter} from '../../ui/server/routes/knowledge-core.js';

const gate = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};

test('W8 Knowledge original HTTP rejects incompatible catalog and preserves unknown partial import outcome without replay', async () => {
  let compatible = false, upstreamResponse, businessCalls = 0;
  const partial = gate(), upstreamClosed = gate(), timeline = [], requests = [];
  const catalog = {api_protocol: 'knowledge-core/v1', modules: {spaces: false, catalog: false, versions: false},
    operations: {import_document: {method: 'POST', path: '/api/km/v1/documents'}}};
  const upstream = http.createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    requests.push({method: req.method, path: req.url, body: Buffer.concat(chunks).toString()});
    if (req.url === '/api/km/config') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({...catalog, api_protocol: compatible ? catalog.api_protocol : 'knowledge-core/v999'}));
      return;
    }
    businessCalls += 1; upstreamResponse = res;
    res.writeHead(200, {'content-type': 'application/json', 'content-length': '500'});
    res.write('{"job_id":"incomplete-original-response');
    timeline.push('upstream-partial-written'); partial.resolve();
    res.once('close', () => {timeline.push('upstream-closed'); upstreamClosed.resolve();});
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const app = express(), owner = createWebHttpRequestOwner(app);
  app.use(express.json());
  app.use((req, res, next) => {req.user = {id: 'local'}; req.moduleRequestSignal = bindModuleRequestAbort(req, res); next();});
  app.use('/km', createKnowledgeCoreRouter({loadConfig: () => ({modules: {knowledge: {
    enabled: true, contract: 'knowledge-core/v1', endpoint: `http://127.0.0.1:${upstream.address().port}`,
    pilotDeckUserId: 'local', methods: ['import_document'], timeoutMs: 5000,
  }}})}));
  owner.trackHandlers();
  const web = http.createServer(app); await new Promise(resolve => web.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${web.address().port}/km/documents`;
  const init = {method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({filename: 'local.txt', content_base64: 'bG9jYWw='})};
  let failure, version, received, observedStatus, returned = false;
  try {
    const refused = await fetch(url, init); version = {status: refused.status, body: await refused.json()};
    assert.equal(version.status, 503); assert.equal(version.body.detail, 'Incompatible Knowledge capability catalog');
    assert.equal(businessCalls, 0, 'incompatible catalog must not reach import owner');
    compatible = true;
    const pending = fetch(url, init).then(async response => {
      observedStatus = response.status; received = await response.json(); returned = true;
      timeline.push('web-outcome-received'); return response;
    });
    await partial.promise;
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(returned, false); assert.equal(observedStatus, undefined,
      'partial upstream success must not publish downstream successful headers');
    timeline.push('web-still-held');
    upstreamResponse.destroy(); await upstreamClosed.promise; await pending;
    assert.equal(observedStatus, 503); assert.equal(received.outcome, 'result_unknown');
    assert.equal(received.error.code, 'RESULT_UNKNOWN'); assert.equal(received.error.retryable, false);
    assert.equal(received.error.details.operation, 'import_document');
    assert.equal(received.error.details.resources.path, '/documents');
    assert.equal(typeof received.error.details.correlationId, 'string');
    assert.deepEqual(received.error.details.recovery,
      {action: 'query_original_owner', owner: 'knowledge', automaticReplay: false});
    assert.equal(JSON.stringify(received).includes('incomplete-original-response'), false);
    await owner.disposeAsync(); await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(businessCalls, 1); assert.equal(requests.filter(row => row.path === '/api/km/config').length, 2);
    const request = requests.find(row => row.path === '/api/km/v1/documents');
    assert.equal(request.method, 'POST'); assert.deepEqual(JSON.parse(request.body), JSON.parse(init.body));
  } catch (error) {failure = error.stack; throw error;}
  finally {
    upstreamResponse?.destroy(); await owner.disposeAsync();
    await new Promise(resolve => {web.close(resolve); web.closeAllConnections();});
    await new Promise(resolve => {upstream.close(resolve); upstream.closeAllConnections();});
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'knowledge-partial-response.json'), JSON.stringify({
      timeline, requests, businessCalls, version, observedStatus, received, failure: failure ?? null,
      scope: 'Original Web HTTP owner, Knowledge router/discovery/request mapping/outcome adapter with real loopback upstream and original fetch. Controlled service catalog/import partial-response failure; no actual Knowledge mutation/provider or remote completion acknowledgement.'}, null, 2));
  }
});
