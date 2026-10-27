import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

const outcome = promise => promise.then(value => ({ ok: true, value }), error => ({ ok: false, error }));
const contains = (error, target) => error === target
  || (error instanceof AggregateError && error.errors.some(child => contains(child, target)));

for (const refuseCleanup of [false, true]) {
  test('W6 Gateway shutdown joins held extension rollback cleanupRefused=' + refuseCleanup, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, 'rollback-shutdown-' + refuseCleanup);
    const other = join(root, 'other');
    for (const path of [root, other]) {
      mkdirSync(path, { recursive: true });
      writeFileSync(join(path, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
    }
    let failing = false;
    let builds = 0;
    let modelCalls = 0;
    const cleanupFailure = new Error('original held rollback cleanup refused');
    const disposed = [];
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let entered;
    const cleanupEntered = new Promise(resolve => { entered = resolve; });
    const provider = (generation, duplicate = false) => ({ providerId: 'test',
      async *stream() { modelCalls++; assert.fail('no provider stream'); },
      async complete() { modelCalls++; assert.fail('no provider complete'); },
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
    let reload;
    let closing;
    let repeated;
    try {
      await local.ready;
      const old = local.registry.resolve(root);
      const untouched = local.registry.resolve(other);
      assert.equal(builds, 2);
      failing = true;
      let reloadSettled = false;
      reload = outcome(local.gateway.reloadExtensions({ projectKey: root, changedPaths: ['plugins/broken'] }));
      void reload.then(() => { reloadSettled = true; });
      await cleanupEntered;

      // Observe the actual stop entry; the refresh stop in the same synchronous phase seals admission.
      let gatewayStopped;
      const stopEntered = new Promise(resolve => { gatewayStopped = resolve; });
      const stop = local.gateway.disposeAsync.bind(local.gateway);
      local.gateway.disposeAsync = reason => {
        const result = stop(reason);
        gatewayStopped();
        return result;
      };
      let closeSettled = false;
      let repeatedSettled = false;
      closing = outcome(local.dispose());
      repeated = outcome(local.dispose());
      void closing.then(() => { closeSettled = true; });
      void repeated.then(() => { repeatedSettled = true; });
      await stopEntered;
      await assert.rejects(local.gateway.reloadExtensions({ projectKey: root }), /runtime refresh is disposed/);
      await nextTurn();
      assert.equal(reloadSettled, false);
      assert.equal(closeSettled, false);
      assert.equal(repeatedSettled, false);
      assert.equal(local.registry.resolve(root), old);
      assert.equal(local.registry.resolve(other), untouched);
      assert.equal(old.runtimeState, 'active');
      assert.equal(untouched.runtimeState, 'active');
      assert.equal(old.publicModelAbort.signal.aborted, false);
      assert.equal(untouched.publicModelAbort.signal.aborted, false);
      assert.equal(disposed.filter(([generation]) => generation <= 2).length, 0);
      assert.equal(builds, 3, 'post-close request must not build another runtime');
      const beforeRelease = { reloadSettled, closeSettled, repeatedSettled,
        oldState: old.runtimeState, otherState: untouched.runtimeState,
        publishedProviderDisposals: 0, admissionRefused: true };

      release();
      const [reloadResult, closeResult, repeatedResult] = await Promise.all([reload, closing, repeated]);
      assert.equal(reloadResult.ok, false);
      assert.equal(closeResult.ok, false);
      assert.equal(repeatedResult.ok, false);
      assert.ok(closeResult.error instanceof AggregateError);
      assert.ok(contains(closeResult.error, reloadResult.error), 'shutdown retains the exact failed refresh');
      assert.equal(repeatedResult.error, closeResult.error, 'wrapper promises join one lifecycle failure');
      if (refuseCleanup) {
        assert.ok(contains(reloadResult.error, cleanupFailure));
        assert.ok(contains(closeResult.error, cleanupFailure));
      }
      assert.equal(local.registry.resolve(root), old);
      assert.equal(local.registry.resolve(other), untouched);
      assert.equal(old.runtimeState, 'active');
      assert.equal(untouched.runtimeState, 'active');
      assert.equal(old.publicModelAbort.signal.aborted, false);
      assert.equal(disposed.filter(([generation]) => generation <= 2).length, 0);
      assert.deepEqual(disposed.filter(([generation]) => generation === 3).sort(), [[3, false], [3, true]]);
      const later = await outcome(local.dispose());
      assert.equal(later.error, closeResult.error);
      await assert.rejects(local.gateway.reloadExtensions({ projectKey: other }), /runtime refresh is disposed/);
      const productResult = { oldState: old.runtimeState, otherState: untouched.runtimeState,
        publishedProviderDisposals: 0, originalRefreshIdentity: contains(closeResult.error, reloadResult.error),
        cleanupErrorIdentity: refuseCleanup ? contains(closeResult.error, cleanupFailure) : null,
        repeatedErrorIdentity: repeatedResult.error === closeResult.error, laterErrorIdentity: later.error === closeResult.error };

      // Product shutdown deliberately retained dependent resources; this is fixture-only cleanup.
      await local.registry.disposeSessionMcpRuntimes();
      const cleanup = await outcome(local.registry.disposeProjectRuntimes());
      assert.equal(cleanup.ok, true, 'direct cleanup disposes published runtimes,not the failed reload candidate');
      assert.equal(old.runtimeState, 'disposed');
      assert.equal(untouched.runtimeState, 'disposed');
      assert.deepEqual(disposed.filter(([generation]) => generation <= 2).sort(), [[1, false], [2, false]]);
      assert.equal(modelCalls, 0);
      const evidence = { refuseCleanup, beforeRelease, productResult, builds, modelCalls, disposed,
        fixtureCleanup: { separateFromProductShutdown: true, ok: cleanup.ok,
          oldState: old.runtimeState, otherState: untouched.runtimeState,
          failedCandidateRecoveryClaimed: false },
        boundary: 'Actual createLocalGateway,scoped registry duplicate-provider failure and explicit rollback barrier. Gateway stop entry observed without replacing stop behavior. No native provider business call,remote work,forced refused cleanup recovery or full lifecycle acceptance.' };
      writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_EXTENSION_ROLLBACK_SHUTDOWN ' + JSON.stringify(evidence));
    } finally {
      release();
      await reload;
      await closing;
      await repeated;
      await outcome(local.dispose());
      await local.registry.disposeSessionMcpRuntimes();
      await outcome(local.registry.disposeProjectRuntimes());
    }
  });
}
