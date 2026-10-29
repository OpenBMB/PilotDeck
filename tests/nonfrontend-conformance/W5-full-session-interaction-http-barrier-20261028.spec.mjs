import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from '../../src/model/protocol/capabilities.ts';

test('W5 full session factory waits for admitted FileChanged HTTP before acknowledging failed startup', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'full-interaction-http-'));
  const events = [], requests = [], registries = [];
  let accept, response, responseReleased = false, factorySettled = false, returnedFailure, modelCalls = 0;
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
  const url = `http://127.0.0.1:${server.address().port}/original-config-hook`;
  fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test'}, router: {enabled: false, stats: {enabled: false}},
    modules: {skills: {enabled: false}}, extension: {builtinPluginsEnabled: {funasr: false}},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: {test: {}}}}}}));
  const originalFailure = new Error('original full-session registration refused with HTTP pending');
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
  const sessionKey = 'full-interaction-http-barrier';
  const register = local.registry.registerSdkConfigChangeHandler.bind(local.registry);
  const sessionRegister = local.registry.registerSessionHookHandler;
  const factory = local.registry.sessionFactory, prepare = factory.prepare;
  let creation, runtime, file;
  try {
    await local.ready;
    await local.registry.setSdkSessionConfig(sessionKey, {hooks: {url, events: {ConfigChange: [{}], FileChanged: [{}]}}}, root);
    runtime = local.registry.resolve(root);
    factory.prepare = async function (...args) {
      const prepared = await Reflect.apply(prepare, this, args);
      const extend = prepared.extendDependencies;
      prepared.extendDependencies = async (...inputs) => {
        const extension = await Reflect.apply(extend, prepared, inputs);
        assert.ok(extension.fileUpdateNotifier);
        file = extension.fileUpdateNotifier.didSave({relativePath: 'original.txt', absolutePath: path.join(root, 'original.txt'),
          root, previousContent: null, content: 'original'});
        let timer;
        try {
          await Promise.race([received, new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Original FileChanged HTTP did not reach server')), 3000);
          })]);
        } finally { clearTimeout(timer); }
        events.push('dependencies.returned.with-http-held');
        return extension;
      };
      return prepared;
    };
    local.registry.registerSdkConfigChangeHandler = (key, handler) => {
      assert.equal(key, sessionKey);
      const remove = register(key, handler); events.push('config.register');
      return () => { remove(); events.push('config.unregister'); };
    };
    local.registry.registerSessionHookHandler = key => {
      assert.equal(key, sessionKey); events.push('session.register.refused'); throw originalFailure;
    };
    creation = local.registry.createSession({sessionKey, projectKey: root, channelKey: 'test'})
      .then(() => { factorySettled = true; events.push('factory.published'); }, error => {
        factorySettled = true; returnedFailure = error; events.push('factory.rejected');
      });
    await Promise.race([received, creation]);
    await Promise.race([creation, new Promise(resolve => setTimeout(resolve, 200))]);
    assert.equal(requests.length, 1);
    assert.equal(new URL(requests[0].url, url).searchParams.get('event'), 'FileChanged');
    assert.equal(requests[0].body.sessionId, sessionKey);
    const observations = {events: [...events], requests, factorySettledWhileHttpHeld: factorySettled,
      responseReleased, serverResponseEnded: response.writableEnded,
      originalFailurePreserved: returnedFailure === originalFailure,
      configHandlerPresent: local.registry.sdkConfigChangeHandlers.has(sessionKey),
      sessionHandlerPresent: local.registry.sessionHookHandlers.has(sessionKey),
      projectLeases: runtime.sessionLeases, finalRegistryState: registries[0]?.state, modelCalls,
      boundary: 'Actual local Gateway registry, factory, runtime bundle, Agent scope and native persistence. A test wrapper delegates original prepare and extendDependencies; the original returned public FileChanged notifier admits real loopback HTTP before unchanged extension values return. Original ConfigChange registration/removal delegates to registry, later registration throws. Response remains held. Controlled original async factory boundary and synthetic nonexecuting loop/model; no remote provider, successful Handle, OS leak or crash claim.'};
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
    assert.equal(factorySettled, false, 'Failed startup must await its admitted original HTTP hook before caller acknowledgment');
    responseReleased = true; events.push('http.release'); response.end('{}');
    await file;
    await creation;
    await file;
    factory.prepare = prepare;
    assert.equal(returnedFailure, originalFailure);
  } finally {
    if (response && !response.writableEnded) {
      responseReleased = true; events.push('http.release.fixture-finally'); response.end('{}');
    }
    await creation;
    local.registry.registerSdkConfigChangeHandler = register;
    local.registry.registerSessionHookHandler = sessionRegister;
    await local.dispose();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.writeFileSync(path.join(root, 'fixture-cleanup.json'), JSON.stringify({events, responseReleased,
      serverClosed: !server.listening, factorySettled, originalFailurePreserved: returnedFailure === originalFailure,
      boundary: 'Fixture-finally response release/server cleanup is excluded from failed production barrier evidence.'}, null, 2));
  }
});
