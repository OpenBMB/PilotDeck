import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

for (const mode of ['prior-refusal', 'during-refusal', 'success']) {
  test('W6 retired runtime cleanup retains shutdown outcome ' + mode, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, mode);
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
    const failure = new Error('original retired provider cleanup refused');
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let entered;
    const started = new Promise(resolve => { entered = resolve; });
    const disposals = [];
    let generations = 0;
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'true' },
      __testModelInvocationProviderFactory: () => {
        const generation = ++generations;
        return [{ providerId: 'test',
          async *stream() { assert.fail('no model stream'); },
          async complete() { assert.fail('no model call'); },
          getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
          getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai',
          getProviderBaseUrl: () => undefined,
          async dispose() {
            disposals.push(generation);
            if (generation !== 1) return;
            entered();
            await held;
            if (mode !== 'success') throw failure;
          },
        }];
      } });
    let stopping;
    try {
      await local.ready;
      const old = local.registry.resolve(root);
      const result = await local.gateway.reloadExtensions({ projectKey: root });
      const replacement = local.registry.resolve(root);
      assert.deepEqual(result.activation, { status: 'published', restartRequired: false,
        generations: [{ projectKey: root, generationId: replacement.generationId }] });
      assert.notEqual(old, replacement);
      await started;
      const observed = old.disposePromise.then(() => ({ ok: true }), error => ({ ok: false, error }));
      let originalOutcome;
      if (mode !== 'during-refusal') {
        release();
        originalOutcome = await observed;
        await nextTurn();
      }
      let settled = false;
      stopping = local.dispose();
      const shutdown = stopping.then(() => ({ ok: true }), error => ({ ok: false, error }));
      void shutdown.then(() => { settled = true; });
      if (mode === 'during-refusal') {
        await nextTurn();
        assert.equal(settled, false);
        release();
        originalOutcome = await observed;
      }
      const outcome = await shutdown;
      assert.equal(outcome.ok, mode === 'success');
      assert.equal(originalOutcome.ok, mode === 'success');
      if (mode !== 'success') assert.equal(outcome.error, originalOutcome.error);
      assert.equal(old.runtimeState, mode === 'success' ? 'disposed' : 'retired');
      assert.equal(replacement.runtimeState, 'disposed');
      assert.deepEqual(disposals, [1, 2]);
      const repeated = await local.dispose().then(() => ({ ok: true }), error => ({ ok: false, error }));
      assert.deepEqual(repeated, outcome);
      assert.throws(() => local.registry.resolve(root), /disposed/);
      const evidence = { mode, oldGeneration: old.generationId, replacementGeneration: replacement.generationId,
        activation: result.activation, originalRejected: !originalOutcome.ok, shutdownRejected: !outcome.ok,
        identicalFailure: mode === 'success' ? null : outcome.error === originalOutcome.error,
        oldState: old.runtimeState, replacementState: replacement.runtimeState, disposals,
        boundary: 'Actual Gateway/registry/resources/provider teardown with controlled provider cleanup barrier. No native process refusal recovery,forced resource release or remote provider acceptance.' };
      writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_RETIRED_RUNTIME_FAILURE ' + JSON.stringify(evidence));
    } finally {
      release();
      await stopping?.catch(() => undefined);
      await local.dispose().catch(() => undefined);
    }
  });
}
