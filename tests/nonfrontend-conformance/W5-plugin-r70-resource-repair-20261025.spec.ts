import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

const gate = () => { let release!: () => void; const promise = new Promise<void>(done => { release = done; }); return { promise, release }; };
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'w5-r70-repair-'));
  const pluginPath = join(root, 'held'); const disposals: number[] = [], validations: number[] = [];
  let instances = 0;
  function create(): PilotDeckLoadedPlugin {
    const id = ++instances; let closed = false;
    const router = { id: 'resource', async decide() { if (closed) throw new Error('original resource closed'); return { model: 'resource-' + id }; } };
    return { name: 'held', path: pluginPath, source: 'builtin', manifest: { name: 'held' },
      routerContributions: [{ id: 'resource', createCustomRouter: () => router }],
      async dispose() { closed = true; disposals.push(id); },
      async rebuild() { const plugin = create(); return { plugin, async validate() {
        const result = await plugin.routerContributions![0]!.createCustomRouter().decide({} as never);
        validations.push(instances); return result?.model === 'resource-' + instances;
      } }; } };
  }
  const original = create(); const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'), builtinPlugins: [original] });
  await runtime.refresh();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath });
  return { root, runtime, owner, original, disposals, validations, create,
    async cleanup() { await runtime.dispose(); await rm(root, { recursive: true, force: true }); } };
}

test('W5 R70 no factory refuses original closed callback counterexample and keeps all admission fenced', async () => {
  const f = await fixture(); delete f.original.rebuild;
  try {
    const oldRouter = f.original.routerContributions![0]!.createCustomRouter();
    await f.owner.drain(); await assert.rejects(oldRouter.decide({} as never), /original resource closed/);
    await assert.rejects(f.owner.finish('cancelled'), { code: 'result_unknown' });
    await f.runtime.refresh(); assert.deepEqual(f.runtime.snapshot(), []);
    assert.equal(f.runtime.createView().lookupRouter('resource'), undefined);
    await assert.rejects(f.owner.finish('cancelled'), { code: 'result_unknown' }); assert.deepEqual(f.disposals, [1]);
  } finally { await f.cleanup(); }
});

test('W5 R70 real rebuild factory validates and publishes new usable resource with exactly owned disposal', async () => {
  const f = await fixture();
  try {
    const oldRouter = f.original.routerContributions![0]!.createCustomRouter();
    await f.owner.drain(); await f.owner.finish('cancelled');
    const fresh = f.runtime.snapshot()[0]!; assert.notEqual(fresh, f.original);
    const router = fresh.routerContributions![0]!.createCustomRouter(); assert.notEqual(router, oldRouter);
    assert.deepEqual(await router.decide({} as never), { model: 'resource-2' });
    await assert.rejects(oldRouter.decide({} as never), /original resource closed/);
    assert.deepEqual(f.validations, [2]); assert.deepEqual(f.disposals, [1]);
    await f.runtime.refresh(); assert.equal(f.runtime.snapshot()[0], fresh);
    assert.deepEqual(await router.decide({} as never), { model: 'resource-2' });
    assert.deepEqual(f.validations, [2]);
  } finally { await f.cleanup(); assert.deepEqual(f.disposals, [1, 2]); }
});

for (const mode of ['false', 'reject', 'identity'] as const) test(`W5 R70 ${mode} rebuild verification cleans new resource and retains fence`, async () => {
  const f = await fixture();
  f.original.rebuild = async () => { const plugin = f.create(); if (mode === 'identity') plugin.name = 'foreign';
    return { plugin, validate() { if (mode === 'reject') throw new Error('validation unavailable'); return false; } }; };
  try {
    await f.owner.drain(); await assert.rejects(f.owner.finish('cancelled'), { code: 'result_unknown' });
    assert.deepEqual(f.disposals, [1, 2]); await f.runtime.refresh(); assert.deepEqual(f.runtime.snapshot(), []);
  } finally { await f.cleanup(); }
});

test('W5 R70 shallow clone factory cannot validate away reused disposed callbacks', async () => {
  const f = await fixture(); let validated = false;
  f.original.rebuild = async () => ({ plugin: { ...f.original }, validate() { validated = true; return true; } });
  try {
    await f.owner.drain(); await assert.rejects(f.owner.finish('cancelled'), { code: 'result_unknown' });
    assert.equal(validated, false); assert.deepEqual(f.disposals, [1]); assert.deepEqual(f.runtime.snapshot(), []);
  } finally { await f.cleanup(); }
});

test('W5 R70 empty factory result cannot bypass validation by loading an existing disk plugin', async () => {
  const f = await fixture();
  await mkdir(f.original.path, { recursive: true });
  await writeFile(join(f.original.path, 'plugin.json'), JSON.stringify({ name: 'held' }));
  f.original.rebuild = async () => undefined as never;
  try {
    await f.owner.drain(); await assert.rejects(f.owner.finish('cancelled'), { code: 'result_unknown' });
    await f.runtime.refresh(); assert.deepEqual(f.runtime.snapshot(), []);
    assert.deepEqual(f.disposals, [1]);
  } finally { await f.cleanup(); }
});

test('W5 R70 held factory validation keeps admission sealed through refresh until actual validation completes', async () => {
  const f = await fixture(), entered = gate(), release = gate(); const rebuild = f.original.rebuild!;
  f.original.rebuild = async () => { const result = await rebuild(); return { plugin: result.plugin, async validate() {
    entered.release(); await release.promise; return result.validate();
  } }; };
  await f.owner.drain(); const pending = f.owner.finish('cancelled');
  try {
    await entered.promise; await f.runtime.refresh(); assert.deepEqual(f.runtime.snapshot(), []);
    assert.equal(f.runtime.createView().lookupRouter('resource'), undefined);
    release.release(); await pending;
    assert.deepEqual(await f.runtime.snapshot()[0]!.routerContributions![0]!.createCustomRouter().decide({} as never), { model: 'resource-2' });
  } finally { release.release(); await pending; await f.cleanup(); }
});
