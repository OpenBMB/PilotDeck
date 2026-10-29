import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from '../../src/model/protocol/capabilities.ts';
import {createNodeExecutionWorldBundle, createExecutionWorldBundleWithOwner} from '../../src/tool/execution-world/ExecutionWorldBundle.ts';

test('W6 project shutdown retains selected network lifetime until original session HTTP body drains', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'project-http-body-'));
  const events = [], requests = [], registries = [];
  let accept, response, modelCalls = 0, handleSettled = false, projectSettled = false;
  let disposal, shutdown, handle, runtime, headersReturned = false, worldDisposeConfirmed = false;
  const received = new Promise(resolve => { accept = resolve; });
  const server = http.createServer((request, reply) => {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      requests.push({url: request.url, method: request.method, body: JSON.parse(body)});
      response = reply; reply.writeHead(200, {'content-type': 'application/json'}); reply.flushHeaders();
      events.push('http.headers.sent'); accept();
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/selected-network-hook`;
  fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test'}, router: {enabled: false, stats: {enabled: false}},
    modules: {skills: {enabled: false}}, extension: {builtinPluginsEnabled: {funasr: false}},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: {test: {}}}}}}));
  const local = createLocalGateway({projectRoot: root, pilotHome: root, builtinPlugins: [],
    permissionMode: 'bypassPermissions', interactionProfile: 'headless',
    env: {...process.env, PILOTDECK_TELEMETRY_DISABLED: '1'},
    __testExecutionWorldBundleFactory: input => {
      const native = createNodeExecutionWorldBundle(input);
      return createExecutionWorldBundleWithOwner({...native, network: {
        async fetch(...args) {
          const original = await Reflect.apply(fetch, globalThis, args);
          headersReturned = true; events.push('network.fetch.returned-original-response');
          return original;
        },
      }}, async () => {
        events.push('world.dispose.started');
        await native.dispose(); worldDisposeConfirmed = true; events.push('world.dispose.confirmed');
      });
    },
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
  const sessionKey = 'project-original-http-body';
  try {
    await local.ready;
    await local.registry.setSdkSessionConfig(sessionKey, {hooks: {url, events: {ConfigChange: [{}]}}}, root);
    runtime = local.registry.resolve(root);
    handle = await local.registry.createSession({sessionKey, projectKey: root, channelKey: 'test'});
    events.push('handle.published');
    assert.equal(runtime.sessionLeases, 1);
    local.registry.dispatchSdkConfigChange({changedPaths: ['pilotdeck.yaml'], changeClasses: ['agent']});
    let timer;
    try {
      await Promise.race([received, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Original selected network HTTP did not reach server')), 3000);
      })]);
    } finally { clearTimeout(timer); }
    for (let attempt = 0; !headersReturned && attempt < 100; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(headersReturned, true);
    const originalDisposal = handle.dispose('original-http-body-held');
    assert.equal(handle.dispose('duplicate-owner-request'), originalDisposal);
    disposal = originalDisposal.then(() => {
      handleSettled = true; events.push('handle.disposed');
    });
    for (let attempt = 0; local.registry.sdkConfigChangeHandlers.has(sessionKey) && attempt < 100; attempt++) {
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.equal(runtime.sessionLeases, 1);
    assert.equal(handle.state, 'draining');
    shutdown = local.registry.disposeProjectRuntimes().then(() => {
      projectSettled = true; events.push('project.shutdown.confirmed');
    });
    let observationTimer;
    try {
      await Promise.race([shutdown, new Promise(resolve => { observationTimer = setTimeout(resolve, 300); })]);
    } finally { clearTimeout(observationTimer); }
    const held = {headersReturned, serverResponseEnded: response.writableEnded, handleState: handle.state,
      handleSettled, projectSettled, worldDisposeConfirmed, runtimeState: runtime.runtimeState,
      projectLeases: runtime.sessionLeases, finalRegistryState: registries[0].state,
      configHandlerPresent: local.registry.sdkConfigChangeHandlers.has(sessionKey),
      sessionHandlerPresent: local.registry.sessionHookHandlers.has(sessionKey), modelCalls};
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({events: [...events], requests, held,
      boundary: 'Actual published local Gateway session, original ConfigChange dispatcher/Handle.dispose/project registry shutdown, native persistence and loopback HTTP. Selected execution world is the real native world plus original lifecycle wrapper and a network fetch that delegates global fetch and returns its exact Response. Server sends headers but holds body. Synthetic nonexecuting loop/model; no remote provider, OS leak, body corruption or crash claim.'}, null, 2));
    assert.equal(projectSettled, false, 'Project shutdown must not confirm selected provider disposal while its original session HTTP body is held');
    assert.equal(worldDisposeConfirmed, false);
    assert.equal(runtime.sessionLeases, 1);
    assert.equal(handleSettled, false);
    assert.equal(local.registry.sdkConfigChangeHandlers.has(sessionKey), false);
    assert.equal(local.registry.sessionHookHandlers.has(sessionKey), false);
    response.end('{}'); events.push('http.body.released');
    await Promise.all([disposal, shutdown]);
    assert.equal(handle.state, 'disposed');
    assert.equal(runtime.sessionLeases, 0);
    assert.equal(runtime.runtimeState, 'disposed');
    assert.equal(worldDisposeConfirmed, true);
    assert.equal(registries[0].state, 'disposed');
    fs.writeFileSync(path.join(root, 'terminal.json'), JSON.stringify({events, handleSettled, projectSettled, worldDisposeConfirmed, projectLeases: runtime.sessionLeases, handleState: handle.state, runtimeState: runtime.runtimeState}, null, 2));
  } finally {
    if (response && !response.writableEnded) { events.push('http.body.released.fixture-finally'); response.end('{}'); }
    await disposal;
    await handle?.dispose('fixture-finally');
    await shutdown;
    await local.dispose();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.writeFileSync(path.join(root, 'fixture-cleanup.json'), JSON.stringify({events, handleSettled, projectSettled,
      worldDisposeConfirmed, serverClosed: !server.listening,
      boundary: 'Fixture-finally body release and cleanup excluded from original project shutdown barrier assertion.'}, null, 2));
  }
});
