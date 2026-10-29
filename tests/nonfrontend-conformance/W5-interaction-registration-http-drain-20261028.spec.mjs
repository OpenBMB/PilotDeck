import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import test from 'node:test';
import {SessionInteractionBundle} from '../../src/cli/SessionInteractionBundle.ts';
import {GatewayPermissionBus} from '../../src/gateway/permission/GatewayPermissionBus.ts';
import {GatewayElicitationBus} from '../../src/gateway/elicitation/GatewayElicitationBus.ts';
import {createNativeInteractionReconnectPort, resolveInteractionProfile} from '../../src/interaction/index.ts';

test('W5 partial interaction registration failure revokes original handler and drains admitted native HTTP hook', async () => {
  const requests = [], events = [], executionEvents = [];
  let received, response;
  const ready = new Promise(resolve => { received = resolve; });
  const server = http.createServer((request, reply) => {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      requests.push({url: request.url, method: request.method, body: JSON.parse(body)});
      response = reply; received();
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(), url = `http://127.0.0.1:${address.port}/original-hook`;
  const reconnect = createNativeInteractionReconnectPort();
  const permissionBus = new GatewayPermissionBus(reconnect), elicitationBus = new GatewayElicitationBus(reconnect);
  const registrationFailure = new Error('original second Gateway registration refused');
  let handler, scopeOwned = 0, observer, file;
  const bundle = new SessionInteractionBundle({sessionKey: 'original-session',
    profile: resolveInteractionProfile('interactive'), canPrompt: true,
    permissionRules: [], hookSettings: {}, projectRoot: process.cwd(),
    shell: {execute() { assert.fail('No shell effect'); }},
    sdkHooks: {url, events: {ConfigChange: [{}], FileChanged: [{}]}},
    gateway: {permissionBus, elicitationBus, interactionReconnect: reconnect,
      emit() { events.push('gateway.emit'); return true; },
      registerConfigChangeHandler(value) {
        events.push('config.register'); handler = value;
        return () => { assert.equal(handler, value); handler = undefined; events.push('config.unregister'); };
      },
      registerSessionHookHandler() { events.push('session.register.refused'); throw registrationFailure; }},
  });
  try {
    observer = bundle.lifecycle.subscribeHookExecutionEvents(event => executionEvents.push(event));
    file = bundle.fileUpdateNotifier.didSave({relativePath: 'original.txt', absolutePath: '/original.txt',
      root: process.cwd(), previousContent: null, content: 'original'});
    await ready;
    assert.equal(requests.length, 1);
    assert.equal(new URL(requests[0].url, url).searchParams.get('event'), 'FileChanged');
    assert.equal(requests[0].body.sessionId, 'original-session');
    assert.throws(() => bundle.attach({own() { scopeOwned++; }}), error => error === registrationFailure);
    assert.equal(scopeOwned, 0);
    assert.equal(handler, undefined);
    assert.deepEqual(events, ['config.register', 'session.register.refused', 'config.unregister']);
    assert.equal(observer.active, true);
    assert.deepEqual(executionEvents.map(event => `${event.hookEvent}:${event.type}`), ['FileChanged:started']);
    await assert.rejects(bundle.lifecycle.dispatch({event: 'PermissionRequest',
      baseInput: {sessionId: 'original-session', cwd: process.cwd(), transcriptPath: ''},
      payload: {toolName: 'write_file', toolCallId: 'late', toolInput: {}}, matchQuery: 'PermissionRequest'}), /draining|disposed/);
    assert.equal(permissionBus.pendingCount('original-session'), 0);
    assert.equal(requests.length, 1);
    response.end('{}');
    await file;
    for (let attempt = 0; observer.active && attempt < 30; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(observer.active, false);
    assert.deepEqual(executionEvents.map(event => `${event.hookEvent}:${event.type}`), ['FileChanged:started', 'FileChanged:response']);
    assert.equal(executionEvents[1].outcome, 'success');
    assert.equal(requests.length, 1);
    const borrowed = permissionBus.register('unrelated-session', {requestId: 'original-pending',
      toolCallId: 'unrelated-call', toolName: 'write_file', resolve() {}, reject() {}});
    assert.equal(borrowed.active, true);
    assert.equal(permissionBus.hasPending('unrelated-session', 'original-pending'), true);
    borrowed.dispose();
    const scene = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'interaction-http-'));
    fs.writeFileSync(path.join(scene, 'observations.json'), JSON.stringify({requests, events, executionEvents,
      originalFailurePreserved: true, configHandlerRevoked: handler === undefined, scopeOwned,
      observerActiveWhileOriginalHttpHeld: true, observerActiveAfterResponse: observer.active,
      originalSessionPending: permissionBus.pendingCount('original-session'), borrowedBusUsableAfterRollback: true,
      boundary: 'Actual SessionInteractionBundle attach partial registration failure with a previously admitted public FileChanged notifier and real local HTTP server/fetch. Controlled Gateway registrations; no real GatewayServer, remote provider, full ProjectSessionRuntimeBundle, contract-version negotiation or full interaction acceptance.'}, null, 2));
  } finally {
    response?.end('{}');
    await file;
    observer?.dispose();
    permissionBus.dispose(); elicitationBus.dispose(); reconnect.dispose();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
