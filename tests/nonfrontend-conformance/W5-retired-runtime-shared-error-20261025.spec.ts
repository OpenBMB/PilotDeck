import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.js';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};

test('W5 distinct retired disposals preserve the same Error twice and drain the healthy replacement', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = join(process.env.W5_ARTIFACT_ROOT, 'shared-retirement-error');
  await mkdir(root);
  await writeFile(join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1,
    agent: { model: 'test/test' }, router: { enabled: false, stats: { enabled: false } },
    extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1',
      apiKey: 'local-only', models: { test: {} } } } } }));
  const failure = new Error('shared original cleanup refusal');
  const entered = [deferred(), deferred()], release = [deferred(), deferred()], healthyDisposed = deferred();
  const disposals: number[] = [];
  let generations = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'true' },
    __testModelInvocationProviderFactory: () => {
      const generation = ++generations;
      return [{ providerId: 'test',
        async *stream() { assert.fail('No model stream'); },
        async complete() { assert.fail('No model call'); },
        getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
        getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai',
        getProviderBaseUrl: () => undefined,
        async dispose() {
          disposals.push(generation);
          if (generation === 3) { healthyDisposed.resolve(); return; }
          entered[generation - 1].resolve();
          await release[generation - 1].promise;
          throw failure;
        },
      }];
    } });
  let stopping: Promise<void> | undefined;
  try {
    await local.ready;
    assert.ok(local.gateway.reloadExtensions);
    const first = local.registry.resolve(root);
    await local.gateway.reloadExtensions({ projectKey: root });
    const second = local.registry.resolve(root);
    await entered[0].promise;
    assert.ok(first.disposePromise);
    const firstOutcome = first.disposePromise.catch(error => error);
    release[0].resolve();
    assert.equal(await firstOutcome, failure);
    await local.gateway.reloadExtensions({ projectKey: root });
    const replacement = local.registry.resolve(root);
    await entered[1].promise;
    assert.ok(second.disposePromise);
    assert.notEqual(first.disposePromise, second.disposePromise);
    const secondOutcome = second.disposePromise.catch(error => error);
    assert.equal(generations, 3);
    assert.equal(new Set([first.generationId, second.generationId, replacement.generationId]).size, 3);
    stopping = Promise.resolve(local.dispose());
    let settled = false;
    const outcome = stopping.then(() => undefined, error => error);
    void outcome.then(() => { settled = true; });
    await healthyDisposed.promise;
    assert.equal(settled, false, 'Shutdown waits for the second retired cleanup');
    release[1].resolve();
    assert.equal(await secondOutcome, failure);
    const aggregate: unknown = await outcome;
    assert.ok(aggregate instanceof AggregateError);
    assert.deepEqual(aggregate.errors, [failure, failure]);
    assert.equal(aggregate.errors[0], failure);
    assert.equal(aggregate.errors[1], failure);
    assert.deepEqual(disposals, [1, 2, 3]);
    assert.equal(first.runtimeState, 'retired');
    assert.equal(second.runtimeState, 'retired');
    assert.equal(replacement.runtimeState, 'disposed');
    assert.equal(await Promise.resolve(local.dispose()).catch(error => error), aggregate);
    assert.deepEqual(disposals, [1, 2, 3], 'Repeated shutdown never retries provider cleanup');
    assert.throws(() => local.registry.resolve(root), /disposed/);
    console.log('W5_SHARED_RETIREMENT_ERROR ' + JSON.stringify({ generations, disposals,
      failures: aggregate.errors.length, sameErrorIdentity: true, repeatedAggregateIdentity: true,
      oldStates: [first.runtimeState, second.runtimeState], replacementState: replacement.runtimeState,
      shutdownWaitedForSecondRetirement: true }));
  } finally {
    release.forEach(gate => gate.resolve());
    await stopping?.catch(() => undefined);
    await Promise.resolve(local.dispose()).catch(() => undefined);
  }
});
