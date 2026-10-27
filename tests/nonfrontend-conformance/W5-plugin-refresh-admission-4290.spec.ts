import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 4290 plugin stop accepting fences all late contribution leases while original full refresh drains', async () => {
  const home = await mkdtemp(join(root!, 'plugin-refresh-admission-'));
  const projectRoot = join(home, 'project'), plugin = join(projectRoot, '.pilotdeck', 'plugins', 'native');
  await mkdir(plugin, { recursive: true });
  const manifest = join(plugin, 'plugin.json'); await writeFile(manifest, JSON.stringify({ name: 'native', version: '1' }));
  const runtime = new PluginRuntime({ projectRoot, pilotHome: join(home, 'pilot') });
  await runtime.refresh(); const originalGeneration = runtime.generation;
  const nativeRead = fs.promises.readFile;
  let enter!: () => void, release!: () => void, reads = 0;
  const entered = new Promise<void>(resolve => { enter = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
  fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
    if (String(args[0]) === manifest) { reads++; enter(); await held; }
    return nativeRead(...args);
  }) as typeof fs.promises.readFile; syncBuiltinESMExports();
  const leases: Array<{ release(): Promise<void> }> = [];
  let refresh: Promise<unknown> | undefined, disposal: Promise<void> | undefined;
  const outcomes: Array<{ method: string; accepted: boolean; generation?: number; reason?: string }> = [];
  try {
    refresh = runtime.refreshWithReport(); await entered;
    disposal = runtime.dispose(); assert.equal(runtime.dispose(), disposal);
    let disposed = false; void disposal.then(() => { disposed = true; });
    await assert.rejects(runtime.refreshWithReport(), /draining/);
    await assert.rejects(runtime.reloadOutputStyles(), /draining/);
    assert.equal(runtime.generation, originalGeneration); assert.equal(disposed, false);
    for (const [method, acquire] of [
      ['acquireSessionContributions', () => runtime.acquireSessionContributions()],
      ['acquireCommandCatalog', () => runtime.acquireCommandCatalog()],
      ['acquireContributionSnapshot', () => runtime.acquireContributionSnapshot()],
    ] as const) {
      try { const lease = acquire(); leases.push(lease); outcomes.push({ method, accepted: true, generation: lease.generation }); }
      catch (error) { outcomes.push({ method, accepted: false, reason: String(error) }); }
    }
    const stateDuringDrain = runtime.lifecycleState;
    release(); await refresh;
    await new Promise(resolve => setImmediate(resolve)); const disposedBeforeLateRelease = disposed;
    await Promise.all(leases.map(lease => lease.release())); await disposal;
    console.log(JSON.stringify({ originalGeneration, stateDuringDrain, outcomes, disposedBeforeLateRelease, finalState: runtime.lifecycleState, reads }));
    assert.equal(runtime.lifecycleState, 'disposed'); assert.equal(reads, 1);
    assert.ok(outcomes.every(outcome => !outcome.accepted), 'After public dispose starts, no new contribution lease may extend original refresh drain');
  } finally {
    release(); await refresh; await Promise.allSettled(leases.map(lease => lease.release())); await disposal; await runtime.dispose();
    fs.promises.readFile = nativeRead; syncBuiltinESMExports();
  }
});
