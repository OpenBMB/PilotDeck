import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from '../../src/model/protocol/capabilities.ts';

test('W6 full session factory preserves original interaction cleanup refusal after registration failure', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'full-interaction-refusal-'));
  fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test'}, router: {enabled: false, stats: {enabled: false}},
    modules: {skills: {enabled: false}}, extension: {builtinPluginsEnabled: {funasr: false}},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: {test: {}}}}}}));
  const events = [], registries = [], inventories = [];
  let modelCalls = 0, acquiredHandler, removedHandler;
  const originalFailure = new Error('original full-session hook registration refused');
  const cleanupFailure = new Error('original ConfigChange cleanup refused after removal');
  const contains = (error, target) => error === target || error?.cause && contains(error.cause, target)
    || error instanceof AggregateError && error.errors.some(child => contains(child, target));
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
      return () => { removedHandler = handler; remove(); events.push('config.unregister'); throw cleanupFailure; };
    };
    local.registry.registerSessionHookHandler = key => {
      assert.equal(key, sessionKey); events.push('session.register.refused'); throw originalFailure;
    };
    const error = await local.registry.createSession({sessionKey, projectKey: root, channelKey: 'test'})
      .then(() => assert.fail('No failed session may publish'), error => error);
    assert.ok(contains(error, originalFailure));
    assert.equal(removedHandler, acquiredHandler);
    assert.equal(local.registry.sdkConfigChangeHandlers.has(sessionKey), false);
    assert.equal(local.registry.sessionHookHandlers.has(sessionKey), false);
    assert.equal(runtime.sessionLeases, 1);
    assert.equal(registries.length, 1);
    assert.equal(registries[0].state, 'disposed');
    assert.equal(modelCalls, 0);
    assert.ok(inventories.some(records => records.some(record => record.instanceId === 'session-tool-catalogue')));
    assert.ok(events.indexOf('inventory.composed') < events.indexOf('config.register'));
    assert.deepEqual(events.slice(-3), ['config.register', 'session.register.refused', 'config.unregister']);
    await new Promise(resolve => setImmediate(resolve));
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({events,
      originalFailurePreserved: Boolean(contains(error, originalFailure)), cleanupFailurePreserved: Boolean(contains(error, cleanupFailure)),
      returnedFailure: {name: error.name, message: error.message, code: error.code ?? null}, originalHandlerRemoved: removedHandler === acquiredHandler,
      configHandlerPresent: local.registry.sdkConfigChangeHandlers.has(sessionKey),
      sessionHandlerPresent: local.registry.sessionHookHandlers.has(sessionKey), projectLeases: runtime.sessionLeases,
      finalRegistryState: registries[0].state, modelCalls, inventories: inventories.map(records => records.map(record => record.instanceId)),
      boundary: 'Actual createLocalGateway/ProjectRuntimeRegistry/ProjectSessionFactory/ProjectSessionRuntimeBundle/Agent scope startup and native session storage. Later registration throws, and original config removal delegates actual removal then throws its own exact cleanup Error. Synthetic nonexecuting loop and model facade. Composed inventory callback precedes attach and is not a published successful Handle. No held hook, peer version mismatch or physical business effect.'}, null, 2));
    assert.ok(contains(error, cleanupFailure), 'Original cleanup refusal must reach failed session caller, not only logging');
  } finally {
    local.registry.registerSdkConfigChangeHandler = register;
    local.registry.registerSessionHookHandler = sessionRegister;
    await assert.rejects(local.dispose(), error => Boolean(contains(error, cleanupFailure)));
    fs.writeFileSync(path.join(root, 'shutdown-refusal.json'), JSON.stringify({retainedGenerations: local.registry.retainedRuntimes.size, cleanupFailurePreserved: true, boundary: 'Original project shutdown rejects unconfirmed dependent cleanup; no retry or confirmed release claim.'}, null, 2));
  }
});
