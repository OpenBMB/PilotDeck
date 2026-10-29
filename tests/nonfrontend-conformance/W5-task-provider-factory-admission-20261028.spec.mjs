import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from '../../src/model/protocol/capabilities.ts';
import {createNodeExecutionWorldBundle} from '../../src/tool/execution-world/ExecutionWorldBundle.ts';

for (const missing of ['getOutput', 'wait', 'stop']) {
  test(`W5 actual project/session factory rejects selected task provider missing ${missing} before Handle publication`, async () => {
    const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `task-provider-${missing}-`));
    fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), JSON.stringify({schemaVersion: 1,
      agent: {model: 'test/test'}, router: {enabled: false, stats: {enabled: false}},
      modules: {skills: {enabled: false}}, extension: {builtinPluginsEnabled: {funasr: false}},
      model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: {test: {}}}}}}));
    const bootstrapRoot = path.join(root, 'bootstrap');
    fs.mkdirSync(bootstrapRoot);
    fs.copyFileSync(path.join(root, 'pilotdeck.yaml'), path.join(bootstrapRoot, 'pilotdeck.yaml'));
    const events = [], inventories = [];
    let acquisitions = 0, providerDisposals = 0, modelCalls = 0, handle, local, failure;
    let releaseCleanup, notifyCleanupStarted;
    const cleanupGate = new Promise(resolve => { releaseCleanup = resolve; });
    const cleanupStarted = new Promise(resolve => { notifyCleanupStarted = resolve; });
    let admissionSettled = false, admission;
    try {
      try {
        local = createLocalGateway({projectRoot: bootstrapRoot, pilotHome: root, builtinPlugins: [],
          permissionMode: 'bypassPermissions', interactionProfile: 'headless',
          env: {...process.env, PILOTDECK_TELEMETRY_DISABLED: '1'},
          __testExecutionWorldBundleFactory: input => {
            if (input.projectRoot === bootstrapRoot) return createNodeExecutionWorldBundle(input);
            assert.equal(input.projectRoot, root);
            acquisitions++; events.push('world.acquired');
            const native = createNodeExecutionWorldBundle(input);
            const tasks = new Proxy(native.backgroundTasks, {get(target, key) {
              if (key === missing) return undefined;
              const value = Reflect.get(target, key);
              return typeof value === 'function' ? value.bind(target) : value;
            }});
            let disposal;
            return {...native, backgroundTasks: tasks, dispose() {
              return disposal ??= (async () => {
                providerDisposals++; events.push('original.world.dispose.started');
                notifyCleanupStarted();
                await cleanupGate;
                await native.dispose(); events.push('original.world.dispose.confirmed');
              })();
            }};
          },
          __testModelFactory: () => ({
            async *stream() { modelCalls++; assert.fail('No model call'); },
            async complete() { modelCalls++; assert.fail('No model call'); },
            getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
            getMultimodal: () => ({input: ['text']}), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
          }),
          __testObserveModuleAssemblyRecords(records) { inventories.push(records.map(record => record.instanceId)); },
          __testAgentLoopFactory: () => ({snapshotFileState: () => ({}), async *run() { assert.fail('No turn'); }}),
        });
        await local.ready;
        admission = local.registry.createSession({sessionKey: `missing-task-${missing}`, projectKey: root, channelKey: 'test'})
          .then(value => { handle = value; events.push('handle.published'); },
            error => { failure = error; events.push('factory.refused'); })
          .finally(() => { admissionSettled = true; });
        await Promise.race([cleanupStarted, admission]);
        await new Promise(resolve => setImmediate(resolve));
        fs.writeFileSync(path.join(root, 'held-cleanup.json'), JSON.stringify({missing, events: [...events],
          acquisitions, providerDisposals, admissionSettled, handlePublished: Boolean(handle),
          projectPublished: local.registry.runtimes.has(root)}, null, 2));
        releaseCleanup();
        await admission;
      } catch (error) { failure = error; events.push('factory.refused'); }
      const runtime = local?.registry.runtimes.get(root);
      fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({missing, events: [...events],
        acquisitions, providerDisposalsAtDecision: providerDisposals, handlePublished: Boolean(handle),
        handleState: handle?.state ?? null, error: failure ? {name: failure.name, message: failure.message, code: failure.code ?? null} : null,
        selectedMissingMethodType: runtime ? typeof runtime.executionWorld.backgroundTasks[missing] : null,
        projectLeases: runtime?.sessionLeases ?? null, modelCalls, inventories,
        boundary: 'Actual LocalGateway project/session factory and native persistence. Gateway bootstrap uses a distinct complete native project; createSession targets a second project whose world delegates all original native resources and task methods except one explicitly absent required BackgroundTaskPort method. Counts concern target world only. Original world disposal wrapper delegates and caches its native cleanup. No task/process/tool execution, turn, external provider, crash or full task graph acceptance.'}, null, 2));
      assert.ok(failure, `Missing required task ${missing} must refuse before a successful Handle is published`);
      assert.equal(handle, undefined);
      assert.match(failure.message, new RegExp(missing));
      assert.equal(modelCalls, 0);
      const held = JSON.parse(fs.readFileSync(path.join(root, 'held-cleanup.json'), 'utf8'));
      assert.equal(held.admissionSettled, false, 'Factory must await original world cleanup before returning refusal');
      assert.equal(held.handlePublished, false);
      assert.equal(held.projectPublished, false);
      assert.equal(held.providerDisposals, 1);
      assert.equal(acquisitions, 1);
      assert.equal(providerDisposals, 1);
      assert.equal(runtime, undefined, 'Invalid project runtime must not be published');
      assert.deepEqual(events, ['world.acquired', 'original.world.dispose.started',
        'original.world.dispose.confirmed', 'factory.refused']);
    } finally {
      releaseCleanup();
      await admission;
      await handle?.dispose('fixture-finally');
      await local?.dispose();
      assert.equal(providerDisposals, 1, 'Final owner cleanup must not dispose the original world again');
      fs.writeFileSync(path.join(root, 'fixture-cleanup.json'), JSON.stringify({events, acquisitions, providerDisposals,
        handleState: handle?.state ?? null, boundary: 'Fixture-finally disposal is separate from failed prepublication validation.'}, null, 2));
    }
  });
}
