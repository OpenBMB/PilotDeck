import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plugin-cleanup-'));
  const cleanupError = new Error('original allocated candidate cleanup refusal');
  const resources: Array<{ closed: boolean; attempts: number }> = [];
  let validate = async () => false;
  let cleanup: () => Promise<void> = async () => { throw cleanupError; };
  function create(): PilotDeckLoadedPlugin {
    const id = resources.length, resource = { closed: false, attempts: 0 };
    resources.push(resource);
    return { name: 'held', path: join(root, 'held'), source: 'builtin', manifest: { name: 'held' },
      routerContributions: [{ id: 'resource', createCustomRouter: () => ({ id: 'resource', async decide() {
        if (resource.closed) throw new Error('closed original resource');
        return { model: 'resource-' + id };
      } }) }],
      async dispose() {
        resource.attempts++;
        if (id > 0) await cleanup();
        resource.closed = true;
      },
      async rebuild() { return { plugin: create(), validate: () => validate() }; },
    };
  }
  const original = create();
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'), builtinPlugins: [original] });
  await runtime.refresh();
  const owner = runtime.createPluginDeletionOwner({ pluginName: original.name, pluginPath: original.path });
  await owner.drain();
  return { runtime, owner, resources, cleanupError,
    validateWith(value: () => Promise<boolean>) { validate = value; },
    cleanupWith(value: () => Promise<void>) { cleanup = value; },
  };
}

test('W5 failed candidate cleanup is retained across repeated cancellation and shared disposal without reallocating or replaying', async () => {
  const f = await fixture();
  await assert.rejects(f.owner.finish('cancelled'), error => error instanceof AggregateError && error.errors.includes(f.cleanupError));
  await assert.rejects(f.owner.finish('cancelled'), error => error === f.cleanupError);
  await f.runtime.refresh();
  assert.deepEqual(f.runtime.snapshot(), []);
  assert.equal(f.runtime.createView().lookupRouter('resource'), undefined);
  assert.deepEqual(f.resources, [{ closed: true, attempts: 1 }, { closed: false, attempts: 1 }]);
  const disposal = f.runtime.dispose();
  assert.equal(f.runtime.dispose(), disposal);
  await assert.rejects(disposal, error => error === f.cleanupError);
  assert.equal(f.runtime.lifecycleState, 'draining');
  await assert.rejects(f.runtime.dispose(), error => error === f.cleanupError);
  await assert.rejects(f.owner.finish('cancelled'), /disposal has started/);
  assert.deepEqual(f.resources, [{ closed: true, attempts: 1 }, { closed: false, attempts: 1 }]);
});

test('W5 held candidate cleanup joins cancellation and disposal until the original refusal settles', async () => {
  const f = await fixture(), entered = gate(), release = gate();
  f.cleanupWith(async () => { entered.release(); await release.promise; throw f.cleanupError; });
  const first = f.owner.finish('cancelled');
  const firstRefusal = assert.rejects(first, error => error instanceof AggregateError && error.errors.includes(f.cleanupError));
  await entered.promise;
  const retryRefusal = assert.rejects(f.owner.finish('cancelled'), { code: 'result_unknown' });
  await new Promise(resolve => setImmediate(resolve));
  let disposed = false;
  const disposal = f.runtime.dispose();
  const disposalRefusal = assert.rejects(disposal, error => error === f.cleanupError).then(() => { disposed = true; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(disposed, false);
    assert.equal(f.runtime.lifecycleState, 'draining');
    assert.equal(f.runtime.createView().lookupRouter('resource'), undefined);
    assert.equal(f.resources.length, 2);
  } finally { release.release(); }
  await Promise.all([firstRefusal, retryRefusal, disposalRefusal]);
  assert.equal(f.runtime.lifecycleState, 'draining');
  assert.deepEqual(f.resources, [{ closed: true, attempts: 1 }, { closed: false, attempts: 1 }]);
});

test('W5 confirmed failed-candidate cleanup permits a later trusted reconstruction and disposes only its fresh resource', async () => {
  const f = await fixture();
  f.cleanupWith(async () => {});
  await assert.rejects(f.owner.finish('cancelled'), /validation failed/);
  assert.deepEqual(f.resources, [{ closed: true, attempts: 1 }, { closed: true, attempts: 1 }]);
  f.validateWith(async () => true);
  await f.owner.finish('cancelled');
  assert.deepEqual(await f.runtime.createView().lookupRouter('resource')!.decide({} as never), { model: 'resource-2' });
  await f.runtime.dispose();
  assert.equal(f.runtime.lifecycleState, 'disposed');
  assert.deepEqual(f.resources, [{ closed: true, attempts: 1 }, { closed: true, attempts: 1 }, { closed: true, attempts: 1 }]);
});

test('W5 disposal during held validation rejects publication and waits for fresh candidate cleanup', async () => {
  const f = await fixture(), entered = gate(), release = gate();
  f.cleanupWith(async () => {});
  f.validateWith(async () => { entered.release(); await release.promise; return true; });
  const cancelled = assert.rejects(f.owner.finish('cancelled'), /runtime disposal has started/);
  await entered.promise;
  let disposed = false;
  const disposal = f.runtime.dispose().then(() => { disposed = true; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(disposed, false);
    assert.equal(f.runtime.lifecycleState, 'draining');
    assert.equal(f.runtime.createView().lookupRouter('resource'), undefined);
  } finally { release.release(); }
  await Promise.all([cancelled, disposal]);
  assert.deepEqual(f.runtime.snapshot(), []);
  assert.equal(f.runtime.lifecycleState, 'disposed');
  assert.deepEqual(f.resources, [{ closed: true, attempts: 1 }, { closed: true, attempts: 1 }]);
});
