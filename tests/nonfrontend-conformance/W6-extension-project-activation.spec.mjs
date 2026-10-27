import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

for (const mode of ['bound', 'ordinary', 'global', 'stage-failure']) {
  test('W6 extension project activation ' + mode, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, mode);
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
    let modelCalls = 0;
    let builds = 0;
    let failStage = false;
    const failure = new Error('selected project stage refused');
    const model = {
      async *stream() { modelCalls++; assert.fail('no model execution'); },
      async complete() { modelCalls++; assert.fail('no model execution'); },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
      getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
    };
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1',
        STAFFDECK_PROJECT_BINDING_ENABLED: mode === 'ordinary' ? 'false' : 'true' },
      __testModelFactory: () => { builds++; if (failStage) throw failure; return model; } });
    let release;
    let lease;
    try {
      await local.ready;
      const original = local.registry.resolve(root);
      const baselineBuilds = builds;
      const barrier = new Promise(resolve => { release = resolve; });
      lease = local.registry.withPublicModelRuntime(original, undefined, async () => {
        await barrier;
        return original.generationId;
      });
      assert.equal(original.sessionLeases, 1);
      const input = { ...(mode === 'global' ? {} : { projectKey: root }), changedPaths: ['.pilotdeck/plugins'] };
      let result;
      if (mode === 'stage-failure') {
        failStage = true;
        await assert.rejects(local.gateway.reloadExtensions(input), error => error === failure);
        assert.equal(builds, baselineBuilds + 1);
        assert.equal(original.runtimeState, 'active');
        assert.equal(original.sessionLeases, 1);
        assert.equal(local.registry.resolve(root), original);
        result = { rejectedWithOriginalError: true, publishedReceipt: false };
      } else {
        result = await local.gateway.reloadExtensions(input);
        assert.equal(result.reloaded, true);
        assert.deepEqual(result.changedPaths, input.changedPaths);
        assert.equal(original.runtimeState, 'retired');
        assert.equal(original.sessionLeases, 1);
        if (mode === 'bound') {
          const next = local.registry.resolve(root);
          assert.notEqual(next, original);
          assert.notEqual(next.generationId, original.generationId);
          assert.equal(next.runtimeState, 'active');
          assert.equal(next.sessionLeases, 0);
          assert.equal(builds, baselineBuilds + 1);
          assert.deepEqual(result.activation, { status: 'published', restartRequired: false,
            generations: [{ projectKey: next.projectRoot, generationId: next.generationId }] });
        } else {
          assert.equal(builds, baselineBuilds);
          assert.deepEqual(result.activation, { status: 'deferred', restartRequired: false, deferredUntil: 'next-runtime' });
        }
      }
      const held = { state: original.runtimeState, leases: original.sessionLeases };
      release();
      assert.equal(await lease, original.generationId);
      assert.equal(original.sessionLeases, 0);
      assert.equal(original.runtimeState, mode === 'stage-failure' ? 'active' : 'disposed');
      assert.equal(modelCalls, 0);
      const evidence = { mode, result, oldGeneration: original.generationId, held,
        final: { state: original.runtimeState, leases: original.sessionLeases, modelCalls },
        boundary: 'Actual Gateway callback and project runtime publication;held public operation lease without executing a model. Not session-router recreation, plugin generation, native child teardown or provider acceptance.' };
      writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_EXTENSION_PROJECT_ACTIVATION ' + JSON.stringify(evidence));
    } finally {
      release?.();
      await lease;
      await local.dispose();
    }
  });
}
