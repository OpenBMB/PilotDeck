import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

const gate = () => { let release!: () => void; const promise = new Promise<void>(done => { release = done; }); return { promise, release }; };
async function diskFixture() {
  const root = await mkdtemp(join(tmpdir(), 'w5-r70-disk-'));
  const pluginPath = join(root, 'project/.pilotdeck/plugins/held');
  await mkdir(join(pluginPath, 'output-styles'), { recursive: true });
  await writeFile(join(pluginPath, 'plugin.json'), JSON.stringify({ name: 'held', version: '1' }));
  const style = join(pluginPath, 'output-styles/local.md'); await writeFile(style, 'original style');
  const runtime = new PluginRuntime({ projectRoot: join(root, 'project'), pilotHome: join(root, 'home') });
  await runtime.refresh();
  return { root, pluginPath, style, runtime, owner: () => runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath }) };
}

test('W5 R70 cancelled builtin reconstruction must produce a usable callback resource', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-r70-callback-')); let closed = false, disposals = 0;
  const callback = async () => { if (closed) throw new Error('original resource closed'); return { model: 'usable' }; };
  const original: PilotDeckLoadedPlugin = { name: 'held', path: join(root, 'held'), source: 'builtin', manifest: { name: 'held' },
    routerContributions: [{ id: 'held-router', createCustomRouter: () => ({ id: 'held-router', decide: callback }) }],
    async dispose() { closed = true; disposals++; } };
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, 'home'), builtinPlugins: [original] });
  try {
    await runtime.refresh(); const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: original.path });
    await owner.drain(); assert.equal(disposals, 1); await owner.finish('cancelled');
    const fresh = runtime.snapshot()[0]!; assert.notEqual(fresh, original);
    const router = fresh.routerContributions![0]!.createCustomRouter();
    await assert.doesNotReject(router.decide({} as never), 'restored callback must own a usable resource');
  } finally { await runtime.dispose(); await rm(root, { recursive: true, force: true }); }
});

test('W5 R70 failed disk reconstruction retains fence and explicit repaired retry loads fresh content', async () => {
  const f = await diskFixture();
  try {
    const original = f.runtime.snapshot()[0]!; const owner = f.owner(); await owner.drain();
    await writeFile(join(f.pluginPath, 'plugin.json'), '{');
    await assert.rejects(owner.finish('cancelled'), { code: 'result_unknown' });
    assert.deepEqual(f.runtime.snapshot(), []); assert.equal(f.runtime.getOutputStyle('held:local'), undefined);
    await f.runtime.refresh(); assert.deepEqual(f.runtime.snapshot(), []);
    await writeFile(join(f.pluginPath, 'plugin.json'), JSON.stringify({ name: 'held', version: '2' }));
    await writeFile(f.style, 'rebuilt style'); await owner.finish('cancelled');
    assert.notEqual(f.runtime.snapshot()[0], original); assert.equal(f.runtime.snapshot()[0]?.manifest.version, '2');
    assert.equal(f.runtime.getOutputStyle('held:local')?.content, 'rebuilt style');
  } finally { await f.runtime.dispose(); await rm(f.root, { recursive: true, force: true }); }
});

for (const operation of ['full', 'style'] as const) test(`W5 R70 held ${operation} native publication cannot reopen a deletion fence`, async () => {
  const f = await diskFixture(), entered = gate(), release = gate(); const nativeRead = fs.promises.readFile;
  let reads = 0;
  fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
    const value = await nativeRead(...args);
    if (String(args[0]) === f.style && ++reads === 1) { entered.release(); await release.promise; }
    return value;
  }) as typeof fs.promises.readFile;
  syncBuiltinESMExports();
  const pending = operation === 'full' ? f.runtime.refresh() : f.runtime.reloadOutputStyles();
  const observed = Promise.allSettled([pending]);
  try {
    await entered.promise; const owner = f.owner(); await owner.drain();
    assert.deepEqual(f.runtime.snapshot(), []); assert.equal(f.runtime.getOutputStyle('held:local'), undefined);
    release.release(); await pending;
    assert.deepEqual(f.runtime.snapshot(), []); assert.equal(f.runtime.getOutputStyle('held:local'), undefined);
    assert.equal(f.runtime.createView().getOutputStyle('held:local'), undefined); await owner.finish('deleted');
  } finally {
    release.release(); await observed; fs.promises.readFile = nativeRead; syncBuiltinESMExports();
    await f.runtime.dispose(); await rm(f.root, { recursive: true, force: true });
  }
});

test('W5 R70 cancelled reconstruction held at native read stays fenced through competing refresh', async () => {
  const f = await diskFixture(); const owner = f.owner(); await owner.drain();
  await writeFile(f.style, 'cancelled fresh style');
  const entered = gate(), release = gate(), nativeRead = fs.promises.readFile; let reads = 0;
  fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
    const value = await nativeRead(...args);
    if (String(args[0]) === f.style && ++reads === 1) { entered.release(); await release.promise; }
    return value;
  }) as typeof fs.promises.readFile;
  syncBuiltinESMExports(); const pending = owner.finish('cancelled'); const observed = Promise.allSettled([pending]);
  try {
    await entered.promise; await f.runtime.refresh();
    assert.deepEqual(f.runtime.snapshot(), []); assert.equal(f.runtime.getOutputStyle('held:local'), undefined);
    release.release(); await pending;
    assert.equal(f.runtime.snapshot().length, 1); assert.equal(f.runtime.getOutputStyle('held:local')?.content, 'cancelled fresh style');
    assert.equal(await readFile(f.style, 'utf8'), 'cancelled fresh style');
  } finally {
    release.release(); await observed; fs.promises.readFile = nativeRead; syncBuiltinESMExports();
    await f.runtime.dispose(); await rm(f.root, { recursive: true, force: true });
  }
});
