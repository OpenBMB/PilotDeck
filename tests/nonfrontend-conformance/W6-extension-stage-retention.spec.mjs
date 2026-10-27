import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

for (const refuseCleanup of [false, true]) {
  test('W6 extension failed stage retains original binding cleanupRefused=' + refuseCleanup, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, 'retention-' + refuseCleanup);
    const other = join(root, 'other');
    for (const path of [root, other]) {
      mkdirSync(path, { recursive: true });
      writeFileSync(join(path, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
    }
    let failing = false;
    let builds = 0;
    let modelCalls = 0;
    const cleanupFailure = new Error('original staged cleanup refused');
    const disposed = [];
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let entered;
    const cleanupEntered = new Promise(resolve => { entered = resolve; });
    const provider = (generation, duplicate = false) => ({ providerId: 'test',
      async *stream() { modelCalls++; assert.fail('no provider stream'); },
      async complete() { modelCalls++; return { role: 'assistant', content: [{ type: 'text', text: String(generation) }], finishReason: 'stop' }; },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
      getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
      async dispose() {
        disposed.push([generation, duplicate]);
        if (duplicate) { entered(); await held; if (refuseCleanup) throw cleanupFailure; }
      },
    });
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'true' },
      __testModelInvocationProviderFactory: () => {
        const generation = ++builds;
        return failing ? [provider(generation), provider(generation, true)] : [provider(generation)];
      } });
    let pending;
    try {
      await local.ready;
      const old = local.registry.resolve(root);
      const untouched = local.registry.resolve(other);
      const initialBuilds = builds;
      failing = true;
      let settled = false;
      pending = local.gateway.reloadExtensions({ projectKey: root, changedPaths: ['plugins/broken'] })
        .then(value => ({ ok: true, value }), error => ({ ok: false, error }));
      void pending.then(() => { settled = true; });
      await cleanupEntered;
      await nextTurn();
      assert.equal(settled, false, 'management must await staged cleanup');
      assert.equal(local.registry.resolve(root), old);
      assert.equal(old.runtimeState, 'active');
      assert.equal(old.publicModelAbort.signal.aborted, false);
      assert.equal(local.registry.resolve(other), untouched);
      assert.equal(untouched.runtimeState, 'active');
      const heldState = { settled, oldState: old.runtimeState, otherState: untouched.runtimeState };
      release();
      const outcome = await pending;
      assert.equal(outcome.ok, false);
      if (refuseCleanup) {
        assert.ok(outcome.error instanceof AggregateError);
        assert.equal(outcome.error.errors.at(-1), cleanupFailure);
      }
      assert.equal(local.registry.resolve(root), old);
      assert.equal(old.runtimeState, 'active');
      const message = await local.registry.withPublicModelRuntime(old, undefined, () => old.model.complete({ provider: 'test', model: 'test', messages: [] }));
      assert.equal(message.content[0].text, '1');
      failing = false;
      const result = await local.gateway.reloadExtensions({ projectKey: root });
      const replacement = local.registry.resolve(root);
      assert.notEqual(replacement, old);
      assert.equal(local.registry.resolve(other), untouched);
      assert.equal(untouched.runtimeState, 'active');
      assert.equal(builds, initialBuilds + 2, 'only selected project stages on each reload');
      assert.deepEqual(result.activation, { status: 'published', restartRequired: false,
        generations: [{ projectKey: root, generationId: replacement.generationId }] });
      const evidence = { refuseCleanup, heldState, oldGeneration: old.generationId,
        untouchedGeneration: untouched.generationId, replacementGeneration: replacement.generationId,
        activation: result.activation, failure: { name: outcome.error.name, cleanupIdentity: refuseCleanup ? outcome.error.errors.at(-1) === cleanupFailure : null },
        modelCalls, builds, disposed, boundary: 'Actual Gateway/scoped registry stage and rollback with owned provider duplicate-registration failure and explicit cleanup barrier;local old provider complete only,no remote provider/plugin contribution/session recreation proof.' };
      writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_EXTENSION_STAGE_RETENTION ' + JSON.stringify(evidence));
    } finally {
      release();
      await pending;
      await local.dispose();
    }
  });
}
