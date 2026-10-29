import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import http from 'node:http';
import test from 'node:test';
import express from '../../ui/node_modules/express/index.js';
import * as httpOwner from '../../ui/server/services/webHttpRequestOwner.js';
import {createModuleRuntimeRouter} from '../../ui/server/routes/modules.js';
import {createRemoteHostCapabilities} from '../../ui/server/pilotdeck-host-remote-transport.mjs';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';

function barrier() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}

test('W8 batch1 HTTP drain cancels a connected module request and joins its held finally', async () => {
  const entered = barrier(), cleaning = barrier(), finish = barrier();
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app);
  app.use(express.json());
  app.use((req, res, next) => {req.user = {id: 'local'}; next();});
  app.use('/api/modules', createModuleRuntimeRouter({loadConfig: () => ({webui: {staffdeckCopy: {
    enabled: true, contract: 'staffdeck.enterprise-copy/v1', pilotDeckUserId: 'local',
    tenantId: 'tenant', actorUserId: 'actor', targetAgentId: 'target',
  }}}), getGateway: async () => ({moduleHostCapabilities: {operations: ['list_tools'],
    async call(operation, input, {signal}) {
      entered.resolve();
      try {
        if (!signal.aborted) await new Promise(resolve => signal.addEventListener('abort', resolve, {once: true}));
        assert.equal(signal.aborted, true);
      } finally {cleaning.resolve(); await finish.promise;}
      throw signal.reason;
    },
  }})}));
  owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const request = http.request({host: '127.0.0.1', port: server.address().port,
    path: '/api/modules/host-capabilities/call', method: 'POST', headers: {'content-type': 'application/json'}});
  request.on('error', () => {});
  request.end(JSON.stringify({operation: 'list_tools', input: {}}));
  try {
    await entered.promise;
    let settled = false;
    const draining = owner.disposeAsync(); draining.then(() => {settled = true;});
    await cleaning.promise;
    await new Promise(setImmediate);
    assert.equal(request.destroyed, false, 'shutdown reaches upstream while client remains connected');
    assert.equal(settled, false, 'shutdown must retain the original handler finally');
    finish.resolve(); await draining;
  } finally {
    finish.resolve(); request.destroy(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});

test('W8 batch1 HTTP drain owns a route registered by admitted middleware', async () => {
  const finish = barrier();
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app), router = express.Router();
  app.use((req, res, next) => {
    router.get('/late', async (_req, response) => {response.end('during-request'); await finish.promise;});
    next();
  });
  app.use('/dynamic', router); owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    assert.equal(await (await fetch(`http://127.0.0.1:${server.address().port}/dynamic/late`)).text(), 'during-request');
    let settled = false;
    const draining = owner.disposeAsync(); draining.then(() => {settled = true;});
    await new Promise(setImmediate); assert.equal(settled, false);
    finish.resolve(); await draining;
  } finally {
    finish.resolve(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});

test('W8 batch1 HTTP drain owns original Express nested parameter callback after response end', async () => {
  const entered = barrier(), finish = barrier();
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app), router = express.Router();
  let parameter;
  router.param('id', async (req, res, next, value) => {
    parameter = value; next(); entered.resolve(); await finish.promise;
  });
  router.get('/:id', (req, res) => res.end(req.params.id));
  app.use('/nested', router); owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    assert.equal(await (await fetch(`http://127.0.0.1:${server.address().port}/nested/original-0`)).text(), 'original-0');
    await entered.promise; assert.equal(parameter, 'original-0');
    let settled = false;
    const draining = owner.disposeAsync(); draining.then(() => {settled = true;});
    await new Promise(setImmediate);
    assert.equal(settled, false, 'response end cannot release returned original parameter callback Promise');
    finish.resolve(); await draining;
  } finally {
    finish.resolve(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});

test('W8 batch1 HTTP drain owns original Express dynamically added nested route', async () => {
  const entered = barrier(), finish = barrier();
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app), router = express.Router();
  app.use('/dynamic', router); owner.trackHandlers();
  router.get('/late', async (req, res) => {res.end('registered-after-scan'); entered.resolve(); await finish.promise;});
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    assert.equal(await (await fetch(`http://127.0.0.1:${server.address().port}/dynamic/late`)).text(), 'registered-after-scan');
    await entered.promise;
    let settled = false;
    const draining = owner.disposeAsync(); draining.then(() => {settled = true;});
    await new Promise(setImmediate);
    assert.equal(settled, false, 'route registered after startup scan must retain original returned Promise');
    finish.resolve(); await draining;
  } finally {
    finish.resolve(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});

test('W8 batch1 HTTP drain rescans parameter continuation before a newly registered route', async () => {
  const finish = barrier();
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app), router = express.Router();
  let parameterCalls = 0, skippedRouteCalls = 0;
  router.param('id', (req, res, next, value) => {
    assert.equal(value, 'original'); parameterCalls++;
    router.get('/original', async (_req, response) => {
      response.end('parameter-registered'); await finish.promise;
    });
    next('route');
  });
  router.get('/:id', () => {skippedRouteCalls++;});
  app.use('/parameter', router); owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/parameter/original`);
    assert.equal(await response.text(), 'parameter-registered');
    assert.equal(parameterCalls, 1); assert.equal(skippedRouteCalls, 0);
    let settled = false;
    const draining = owner.disposeAsync(); draining.then(() => {settled = true;});
    await new Promise(setImmediate);
    assert.equal(settled, false, 'parameter continuation must retain newly registered route Promise');
    finish.resolve(); await draining;
  } finally {
    finish.resolve(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});

test('W8 batch1 HTTP drain exercises actual remote host stream and preserves upstream cleanup boundary', async () => {
  const entered = barrier(), cancelled = barrier(), cleaning = barrier(), release = barrier(), finished = barrier();
  const calls = [], principals = [];
  let finalized = false;
  const runtime = await startGatewayServer({gateway: {describeServer: () => ({})}, host: '127.0.0.1', port: 0,
    token: 'w8-host-http-local-only', publicHostCapabilities: principal => {
      principals.push(principal);
      return {operations: ['model_stream'], async call(operation, input, {signal}) {
        calls.push({operation, input});
        return {status: 200, headers: {'content-type': 'application/x-ndjson', 'x-request-id': 'original-request',
          'x-pilotdeck-model-id': 'original-model', 'x-pilotdeck-provider-id': 'original-provider'},
          body: (async function* () {
            try {
              yield {type: 'original', count: 0, complete: false};
              if (input.hold) {
                entered.resolve();
                if (!signal.aborted) await new Promise(resolve => signal.addEventListener('abort', resolve, {once: true}));
                cancelled.resolve();
              }
            } finally {
              if (input.hold) {cleaning.resolve(); await release.promise; finalized = true; finished.resolve();}
            }
          })()};
      }};
    }});
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app);
  app.use(express.json());
  app.use((req, res, next) => {req.user = {id: 'local'}; next();});
  app.use('/api/modules', createModuleRuntimeRouter({loadConfig: () => ({webui: {staffdeckCopy: {
    enabled: true, contract: 'staffdeck.enterprise-copy/v1', pilotDeckUserId: 'local',
    tenantId: 'tenant', actorUserId: 'actor', targetAgentId: 'target',
  }}}), getGateway: async () => ({}),
  getHostCapabilities: ({principal, signal}) => createRemoteHostCapabilities({url: runtime.wsUrl, token: runtime.token, principal, signal})}));
  owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/modules/host-capabilities/callback`;
  const abort = new AbortController();
  let reader;
  try {
    const normal = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({operation: 'model_stream', input: {hold: false}})});
    assert.equal(normal.status, 200);
    assert.equal(normal.headers.get('x-request-id'), 'original-request');
    assert.equal(normal.headers.get('x-pilotdeck-model-id'), 'original-model');
    assert.equal(normal.headers.get('x-pilotdeck-provider-id'), 'original-provider');
    assert.equal(await normal.text(), '{"type":"original","count":0,"complete":false}\n');
    const held = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json'}, signal: abort.signal,
      body: JSON.stringify({operation: 'model_stream', input: {hold: true}})});
    reader = held.body.getReader();
    assert.equal(new TextDecoder().decode((await reader.read()).value), '{"type":"original","count":0,"complete":false}\n');
    await entered.promise;
    let drained = false;
    const draining = owner.disposeAsync(); draining.then(() => {drained = true;});
    await new Promise(setImmediate);
    assert.equal(drained, false, 'live returned route pipeline must remain owned');
    abort.abort();
    await cancelled.promise; await cleaning.promise;
    await draining;
    assert.equal(finalized, false, 'local HTTP completion does not confirm upstream source cleanup');
    assert.equal(principals.length, 4, 'each call uses original describe and call HTTP endpoints');
    assert.ok(principals.every(row => row.pilotDeckUserId === 'local' && row.tenantId === 'tenant' && row.actorUserId === 'actor' && row.agentId === 'target'));
    assert.deepEqual(calls, [{operation: 'model_stream', input: {hold: false}}, {operation: 'model_stream', input: {hold: true}}]);
    release.resolve(); await finished.promise;
    assert.equal(finalized, true);
  } finally {
    abort.abort(); release.resolve(); await reader?.cancel().catch(() => {}); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
    await runtime.close();
  }
});

test('W8 batch1 HTTP drain retains original module handler after client disconnect', async () => {
  assert.equal(typeof httpOwner.createWebHttpRequestOwner, 'function');
  const entered = barrier(), finish = barrier(), finished = barrier(), aborted = barrier();
  const app = express();
  const owner = httpOwner.createWebHttpRequestOwner(app);
  app.use(express.json());
  app.use((req, res, next) => {req.user = {id: 'local'}; next();});
  app.use('/api/modules', createModuleRuntimeRouter({loadConfig: () => ({webui: {staffdeckCopy: {
    enabled: true, contract: 'staffdeck.enterprise-copy/v1', pilotDeckUserId: 'local',
    tenantId: 'tenant', actorUserId: 'actor', targetAgentId: 'target',
  }}}), getGateway: async () => ({moduleHostCapabilities: {operations: ['list_tools'],
    async call(operation, input, {signal}) {
      signal.addEventListener('abort', aborted.resolve, {once: true});
      entered.resolve();
      try {await finish.promise; return {status: 200, body: {data: []}};}
      finally {finished.resolve();}
    },
  }})}));
  owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const request = http.request({host: '127.0.0.1', port: server.address().port,
    path: '/api/modules/host-capabilities/call', method: 'POST', headers: {'content-type': 'application/json'}});
  request.on('error', () => {});
  request.end(JSON.stringify({operation: 'list_tools', input: {}}));
  try {
    await entered.promise;
    request.destroy();
    await aborted.promise;
    let settled = false;
    const draining = owner.disposeAsync();
    assert.equal(owner.disposeAsync(), draining);
    draining.then(() => {settled = true;});
    await new Promise(setImmediate);
    assert.equal(settled, false, 'client close cannot release original handler Promise');
    finish.resolve();
    await finished.promise;
    await draining;
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/modules/runtime`);
    assert.equal(response.status, 503);
  } finally {
    finish.resolve(); request.destroy();
    await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});

test('W8 batch1 HTTP drain retains response-ended work and original Express error handling', async () => {
  assert.equal(typeof httpOwner.createWebHttpRequestOwner, 'function');
  const entered = barrier(), finish = barrier();
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app);
  let errors = 0;
  app.get('/held', async (req, res) => {res.end('original'); entered.resolve(); await finish.promise;});
  app.get('/error', async () => {throw new Error('original rejected route');});
  app.use((error, req, res, next) => {errors++; res.status(500).end(error.message);});
  owner.trackHandlers(); owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const error = await fetch(url + '/error');
    assert.equal(error.status, 500); assert.equal(await error.text(), 'original rejected route');
    assert.equal(errors, 1);
    assert.equal(await (await fetch(url + '/held')).text(), 'original');
    await entered.promise;
    let settled = false;
    const draining = owner.disposeAsync(); draining.then(() => {settled = true;});
    await new Promise(setImmediate); assert.equal(settled, false);
    finish.resolve(); await draining;
    const source = readFileSync(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
    assert.match(source, /const httpDrained = webHttpRequests\.disposeAsync\(\)/);
    assert.match(source, /await release\(\(\) => httpDrained\)/);
  } finally {
    finish.resolve(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});

test('W8 batch1 HTTP drain owns a late admitted middleware continuation during shutdown', async () => {
  const entered = barrier(), proceed = barrier(), reached = barrier(), finish = barrier();
  const app = express(), owner = httpOwner.createWebHttpRequestOwner(app);
  app.use(async (req, res, next) => {
    res.end('original middleware response');
    entered.resolve(); await proceed.promise; next();
  });
  app.get('/late', async () => {reached.resolve(); await finish.promise;});
  owner.trackHandlers();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await (await fetch(`http://127.0.0.1:${server.address().port}/late`)).text();
    await entered.promise;
    let settled = false;
    const draining = owner.disposeAsync(); draining.then(() => {settled = true;});
    proceed.resolve(); await reached.promise;
    await new Promise(setImmediate);
    assert.equal(settled, false, 'late admitted handler must inherit active ownership');
    finish.resolve(); await draining;
  } finally {
    proceed.resolve(); finish.resolve(); await owner.disposeAsync();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});
