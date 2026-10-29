import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from '../../src/model/protocol/capabilities.ts';

test('W5 published session Handle remains draining until original ConfigChange HTTP completes', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'published-http-dispose-'));
  const events = [], requests = [], registries = [];
  let accept, response, modelCalls = 0, settled = false, disposal, handle, runtime;
  const received = new Promise(resolve => { accept = resolve; });
  const server = http.createServer((request, reply) => {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      requests.push({url: request.url, method: request.method, body: JSON.parse(body)});
      response = reply; events.push('http.received'); accept();
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/published-config-hook`;
  fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test'}, router: {enabled: false, stats: {enabled: false}},
    modules: {skills: {enabled: false}}, extension: {builtinPluginsEnabled: {funasr: false}},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: {test: {}}}}}}));
  const local = createLocalGateway({projectRoot: root, pilotHome: root, builtinPlugins: [],
    permissionMode: 'bypassPermissions', interactionProfile: 'headless',
    env: {...process.env, PILOTDECK_TELEMETRY_DISABLED: '1'},
    __testModelFactory: () => ({
      async *stream() { modelCalls++; assert.fail('No model call'); },
      async complete() { modelCalls++; assert.fail('No model call'); },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
      getMultimodal: () => ({input: ['text']}), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
    }),
    __testAgentLoopFactory: input => {
      registries.push(input.dependencies.tools.registry);
      return {snapshotFileState: () => ({}), async *run() { assert.fail('No turn'); }};
    },
  });
  const sessionKey = 'published-original-http';
  try {
    await local.ready;
    await local.registry.setSdkSessionConfig(sessionKey, {hooks: {url, events: {ConfigChange: [{}]}}}, root);
    runtime = local.registry.resolve(root);
    const borrowedProjectTools = runtime.tools;
    handle = await local.registry.createSession({sessionKey, projectKey: root, channelKey: 'test'});
    events.push('handle.published');
    assert.equal(handle.state, 'active');
    assert.equal(runtime.sessionLeases, 1);
    assert.equal(registries.length, 1);
    assert.equal(registries[0].state, 'active');
    assert.equal(local.registry.sdkConfigChangeHandlers.has(sessionKey), true);
    assert.equal(local.registry.sessionHookHandlers.has(sessionKey), true);
    local.registry.dispatchSdkConfigChange({changedPaths: ['pilotdeck.yaml'], changeClasses: ['agent']});
    let timer;
    try {
      await Promise.race([received, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Original ConfigChange HTTP did not reach server')), 3000);
      })]);
    } finally { clearTimeout(timer); }
    const originalDisposal = handle.dispose('original-http-held');
    disposal = originalDisposal.then(() => { settled = true; events.push('handle.disposed'); });
    assert.equal(handle.dispose('duplicate-owner-request'), originalDisposal);
    for (let attempt = 0; local.registry.sdkConfigChangeHandlers.has(sessionKey) && attempt < 100; attempt++) {
      await new Promise(resolve => setImmediate(resolve));
    }
    const held = {state: handle.state, settled, serverResponseEnded: response.writableEnded,
      configHandlerPresent: local.registry.sdkConfigChangeHandlers.has(sessionKey),
      sessionHandlerPresent: local.registry.sessionHookHandlers.has(sessionKey),
      projectLeases: runtime.sessionLeases, finalRegistryState: registries[0].state,
      borrowedProjectRegistryState: borrowedProjectTools.state};
    assert.deepEqual([held.state, held.settled, held.serverResponseEnded,
      held.configHandlerPresent, held.sessionHandlerPresent], ['draining', false, false, false, false]);
    local.registry.dispatchSdkConfigChange({changedPaths: ['late.yaml'], changeClasses: ['agent']});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    events.push('http.release'); response.end('{}');
    await disposal;
    assert.equal(handle.state, 'disposed');
    assert.equal(registries[0].state, 'disposed');
    assert.equal(runtime.sessionLeases, 0);
    assert.equal(borrowedProjectTools.state, 'active');
    assert.equal(modelCalls, 0);
    assert.equal(requests[0].body.sessionId, sessionKey);
    assert.equal(requests[0].body.hookEventName, 'ConfigChange');
    assert.ok(events.indexOf('http.release') < events.indexOf('handle.disposed'));
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({events, requests, held,
      terminal: {state: handle.state, settled, finalRegistryState: registries[0].state,
        projectLeases: runtime.sessionLeases, borrowedProjectRegistryState: borrowedProjectTools.state, modelCalls},
      boundary: 'Actual local Gateway registry, factory, runtime bundle, Agent scope, native persistence and published Handle. Public registry dispatcher admits real loopback ConfigChange HTTP after successful creation, then original Handle.dispose waits. Synthetic nonexecuting loop/model; no pre-attach wrapper, remote provider, turn effects, cleanup refusal, crash or complete interaction acceptance.'}, null, 2));
  } finally {
    response?.end('{}');
    await disposal;
    await handle?.dispose('fixture-finally');
    await local.dispose();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
