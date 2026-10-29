import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from '../../src/model/protocol/capabilities.ts';

test('W5 full session factory unwinds original interaction handler and selected scope after later registration refusal', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'full-interaction-'));
  fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test'}, router: {enabled: false, stats: {enabled: false}},
    modules: {skills: {enabled: false}}, extension: {builtinPluginsEnabled: {funasr: false}},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: {test: {}}}}}}));
  const events = [], registries = [], inventories = [];
  let modelCalls = 0, acquiredHandler, removedHandler;
  const originalFailure = new Error('original full-session hook registration refused');
  const local = createLocalGateway({projectRoot: root, pilotHome: root, builtinPlugins: [],
    permissionMode: 'bypassPermissions', interactionProfile: 'headless',
    env: {...process.env, PILOTDECK_TELEMETRY_DISABLED: '1'},
    __testModelFactory: () => ({
      async *stream() { modelCalls++; assert.fail('No model call'); },
      async complete() { modelCalls++; assert.fail('No model call'); },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
      getMultimodal: () => ({input: ['text']}), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
    }),
    __testObserveModuleAssemblyRecords(records) { inventories.push(records); events.push('inventory.composed'); },
    __testAgentLoopFactory: input => {
      registries.push(input.dependencies.tools.registry); events.push('loop.constructed');
      return {snapshotFileState: () => ({}), async *run() { assert.fail('No turn'); }};
    },
  });
  const sessionKey = 'full-interaction-refusal';
  const register = local.registry.registerSdkConfigChangeHandler.bind(local.registry);
  const sessionRegister = local.registry.registerSessionHookHandler;
  try {
    await local.ready;
    await local.registry.setSdkSessionConfig(sessionKey, {hooks: {
      url: 'http://127.0.0.1:1/not-called', events: {ConfigChange: [{}], FileChanged: [{}]},
    }}, root);
    const runtime = local.registry.resolve(root);
    assert.equal(runtime.sessionLeases, 0);
    local.registry.registerSdkConfigChangeHandler = (key, handler) => {
      assert.equal(key, sessionKey); acquiredHandler = handler;
      const remove = register(key, handler); events.push('config.register');
      return () => { removedHandler = handler; remove(); events.push('config.unregister'); };
    };
    local.registry.registerSessionHookHandler = key => {
      assert.equal(key, sessionKey); events.push('session.register.refused'); throw originalFailure;
    };
    const error = await local.registry.createSession({sessionKey, projectKey: root, channelKey: 'test'})
      .then(() => assert.fail('No failed session may publish'), error => error);
    assert.equal(error, originalFailure);
    assert.equal(removedHandler, acquiredHandler);
    assert.equal(local.registry.sdkConfigChangeHandlers.has(sessionKey), false);
    assert.equal(local.registry.sessionHookHandlers.has(sessionKey), false);
    assert.equal(runtime.sessionLeases, 0);
    assert.equal(registries.length, 1);
    assert.equal(registries[0].state, 'disposed');
    assert.equal(modelCalls, 0);
    assert.ok(inventories.some(records => records.some(record => record.instanceId === 'session-tool-catalogue')));
    assert.ok(events.indexOf('inventory.composed') < events.indexOf('config.register'));
    assert.deepEqual(events.slice(-3), ['config.register', 'session.register.refused', 'config.unregister']);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({events,
      originalFailurePreserved: error === originalFailure, originalHandlerRemoved: removedHandler === acquiredHandler,
      configHandlerPresent: local.registry.sdkConfigChangeHandlers.has(sessionKey),
      sessionHandlerPresent: local.registry.sessionHookHandlers.has(sessionKey), projectLeases: runtime.sessionLeases,
      finalRegistryState: registries[0].state, modelCalls, inventories: inventories.map(records => records.map(record => record.instanceId)),
      boundary: 'Actual createLocalGateway/ProjectRuntimeRegistry/ProjectSessionFactory/ProjectSessionRuntimeBundle/Agent scope startup and native session storage. One selected Gateway registration boundary throws; original config registration/remove runs. Synthetic nonexecuting loop and model facade. Composed inventory callback precedes attach and is not a published successful Handle. No held hook, cleanup refusal, peer version mismatch or physical business effect.'}, null, 2));
  } finally {
    local.registry.registerSdkConfigChangeHandler = register;
    local.registry.registerSessionHookHandler = sessionRegister;
    await local.dispose();
  }
});
