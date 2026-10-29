import assert from 'node:assert/strict';
import { mkdir, mkdtemp, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

for (const phase of ['leased', 'disposing'] as const) {
  test(`W5 builtin disk fallback retains current instance while original is ${phase}`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'plugin-builtin-fallback-'));
    const pluginPath = join(home, 'builtin');
    await mkdir(pluginPath);
    const entered = gate();
    const held = gate();
    let originalDisposals = 0;
    const original: PilotDeckLoadedPlugin = {
      name: 'builtin-fallback', source: 'builtin', path: pluginPath,
      manifest: { name: 'builtin-fallback', version: 'programmatic' },
      async dispose() {
        originalDisposals++;
        entered.release();
        await held.promise;
      },
    };
    const runtime = new PluginRuntime({ projectRoot: join(home, 'project'), pilotHome: join(home, 'pilot'),
      builtinPlugins: [original], contributionOwner: { assertAdmission() {} } });
    let lease: ReturnType<PluginRuntime['acquireSessionContributions']> | undefined;
    let release: Promise<void> | undefined;
    try {
      await runtime.refreshWithReport();
      assert.equal(runtime.snapshot()[0], original);
      lease = runtime.acquireSessionContributions();
      const manifest = join(pluginPath, 'plugin.json');
      await writeFile(manifest, JSON.stringify({ name: original.name, version: 'disk' }));
      const replaced = await runtime.refreshWithReport();
      const active = replaced.next[0]!;
      assert.notEqual(active, original);
      assert.equal(active.manifest.version, 'disk');
      if (phase === 'disposing') {
        release = lease.release();
        await entered.promise;
      }
      await unlink(manifest);
      const fallback = await runtime.refreshWithReport();
      assert.equal(fallback.generation, replaced.generation + 1);
      assert.deepEqual(fallback.next, [active]);
      assert.equal(runtime.snapshot()[0], active);
      assert.deepEqual(fallback.added, []);
      assert.deepEqual(fallback.removed, []);
      assert.equal(originalDisposals, phase === 'disposing' ? 1 : 0);
      const currentLease = runtime.acquireSessionContributions();
      assert.equal(currentLease.generation, fallback.generation);
      await currentLease.release();
    } finally {
      held.release();
      await (release ?? lease?.release());
      await runtime.dispose();
    }
    assert.equal(originalDisposals, 1);
    assert.equal(runtime.lifecycleState, 'disposed');
  });
}
