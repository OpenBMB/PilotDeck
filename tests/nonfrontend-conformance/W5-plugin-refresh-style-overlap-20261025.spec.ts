import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

for (const heldOperation of ['full', 'style'] as const) {
  test(`W5 plugin ${heldOperation} captured old style publishes after newer overlapping operation`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plugin-style-overlap-'));
    const projectRoot = join(root, 'project'), plugin = join(projectRoot, '.pilotdeck/plugins/native');
    await mkdir(join(plugin, 'output-styles'), { recursive: true });
    await writeFile(join(plugin, 'plugin.json'), JSON.stringify({ name: 'native', version: '1' }));
    const style = join(plugin, 'output-styles/local.md'); await writeFile(style, 'Original style');
    const runtime = new PluginRuntime({ projectRoot, pilotHome: join(root, 'home') });
    await runtime.refresh(); const initialGeneration = runtime.generation, name = runtime.listOutputStyles()[0]!.name;
    const oldLease = runtime.acquireSessionContributions();
    const nativeRead = fs.promises.readFile, entered = deferred(), release = deferred(); let styleReads = 0;
    fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
      const result = await nativeRead(...args);
      if (String(args[0]) === style && ++styleReads === 1) { entered.resolve(); await release.promise; }
      return result;
    }) as typeof fs.promises.readFile;
    syncBuiltinESMExports();
    const pending = heldOperation === 'full' ? runtime.refreshWithReport() : runtime.reloadOutputStyles();
    const observed = Promise.allSettled([pending]);
    try {
      await entered.promise;
      await writeFile(style, 'Newer style');
      if (heldOperation === 'full') {
        const newer = await runtime.reloadOutputStyles(); assert.ok(newer.changed.includes(name));
        assert.equal(runtime.generation, initialGeneration);
      } else {
        const newer = await runtime.refreshWithReport(); assert.equal(newer.generation, initialGeneration + 1);
      }
      assert.equal(runtime.getOutputStyle(name)?.content, 'Newer style');
      const generationBeforeRelease = runtime.generation;
      release.resolve(); await pending;
      assert.equal(styleReads, 2); assert.equal(await nativeRead(style, 'utf8'), 'Newer style');
      assert.equal(runtime.getOutputStyle(name)?.content, 'Original style');
      assert.equal(runtime.generation, initialGeneration + 1);
      const registryStyle = runtime.snapshotContributions().outputStyles.find(item => item.name === name)?.content;
      assert.equal(registryStyle, heldOperation === 'full' ? 'Original style' : 'Newer style');
      assert.equal(oldLease.generation, initialGeneration);
      t.diagnostic(JSON.stringify({ heldOperation, capturedReadBeforeGate: true, styleReads,
        initialGeneration, generationBeforeRelease, finalGeneration: runtime.generation,
        diskStyle: 'Newer style', outputStyle: runtime.getOutputStyle(name)?.content, registryStyle,
        oldSessionGeneration: oldLease.generation, boundary: 'Two actual native loaders in one PluginRuntime;wrapper holds original native read result before loader consumes it' }));
    } finally {
      release.resolve(); await observed; fs.promises.readFile = nativeRead; syncBuiltinESMExports();
      await oldLease.release(); await runtime.dispose();
    }
  });
}
