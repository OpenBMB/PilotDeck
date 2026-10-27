import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';

for (const published of [false, true]) {
  test(`W6 request41 reload publication cannot certify held plugin session/catalog drain published=${published}`, async () => {
    const root = join(process.env.W6_ARTIFACT_ROOT, published ? 'published' : 'deferred');
    const plugin = join(root, '.pilotdeck/plugins/held');
    await mkdir(join(plugin, 'commands'), { recursive: true });
    await writeFile(join(plugin, 'plugin.json'), JSON.stringify({ name: 'held', version: '1' }));
    await writeFile(join(plugin, 'commands/held.md'), '---\ndescription: Held command\n---\nOriginal retained command');
    await writeFile(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
    const model = new ChainModel(async function* () { assert.fail('reload must not call model'); });
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: String(published) },
      __testModelFactory: () => model });
    let session;
    let catalog;
    let releaseRuntime;
    let runtimeUse;
    let old;
    let disposals = 0;
    try {
      await local.ready;
      old = local.registry.resolve(root);
      await old.pluginRuntime.refresh();
      session = old.pluginRuntime.acquireSessionContributions();
      catalog = old.pluginRuntime.acquireCommandCatalog();
      assert.equal(session.generation, catalog.generation);
      const loaded = old.pluginRuntime.snapshot().find(value => value.name === 'held');
      assert.ok(loaded);
      loaded.dispose = async () => { disposals++; };
      const held = new Promise(resolve => { releaseRuntime = resolve; });
      runtimeUse = local.registry.withPublicModelRuntime(old, undefined, () => held);
      const input = { projectKey: root, changedPaths: [plugin] };
      const result = await local.gateway.reloadExtensions(input);
      await nextTurn();
      assert.equal(old.runtimeState, 'retired');
      assert.equal(old.sessionLeases, 1);
      assert.equal(disposals, 0);
      assert.match(session.contributions.commands[0].content, /Original retained command/);
      assert.match(catalog.contributions.commands[0].content, /Original retained command/);
      assert.equal(await readFile(join(plugin, 'plugin.json'), 'utf8'), JSON.stringify({ name: 'held', version: '1' }));
      assert.equal(result.reloaded, true);
      assert.equal(result.activation.status, published ? 'published' : 'deferred');
      if (published) {
        const next = local.registry.resolve(root);
        assert.deepEqual(result.activation.generations, [{ projectKey: root, generationId: next.generationId }]);
        assert.notEqual(next.generationId, old.generationId);
      } else assert.equal(result.activation.generations, undefined);
      assert.equal(result.reason, 'result_unknown', 'management reload must disclose unconfirmed contribution drain');
      releaseRuntime();
      let released = false;
      void runtimeUse.then(() => { released = true; });
      await nextTurn();
      assert.equal(released, false, 'runtime disposal still waits for plugin contributions');
      const sessionRelease = session.release();
      session = undefined;
      await nextTurn();
      assert.equal(disposals, 0, 'catalog lease still holds plugin');
      const catalogRelease = catalog.release();
      catalog = undefined;
      await Promise.all([sessionRelease, catalogRelease, runtimeUse]);
      assert.equal(disposals, 1);
      assert.equal(old.runtimeState, 'disposed');
      assert.equal(model.requests.length, 0);
      console.log('W6_PLUGIN_DRAIN41 ' + JSON.stringify({ published, result,
        oldProjectGeneration: old.generationId, pluginGeneration: old.pluginRuntime.generation,
        disposals, filesPreserved: true, modelRequests: 0 }));
    } finally {
      releaseRuntime?.();
      await Promise.allSettled([session?.release(), catalog?.release()]);
      await runtimeUse;
      await local.dispose();
    }
  });
}
