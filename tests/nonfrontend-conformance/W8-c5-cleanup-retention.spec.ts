import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';

test('C5 failed reconstruction cleanup remains owned across retry and runtime disposal', async () => {
  const root = process.env.W8_NATIVE_ARTIFACT!;
  const resources = new Map<number, { closed: boolean; cleanupAttempts: number }>();
  let allocated = 0;
  function create(): PilotDeckLoadedPlugin {
    const id = ++allocated;
    const resource = { closed: false, cleanupAttempts: 0 }; resources.set(id, resource);
    return { name: 'held', path: path.join(root, 'held'), source: 'builtin', manifest: { name: 'held' },
      routerContributions: [{ id: 'resource', createCustomRouter: () => ({ id: 'resource', async decide() {
        if (resource.closed) throw Error('Resource closed'); return { model: `resource-${id}` };
      } }) }],
      async dispose() {
        resource.cleanupAttempts++;
        if (id !== 1) throw Error(`Allocated candidate ${id} cleanup refused`);
        resource.closed = true;
      },
      async rebuild() { return { plugin: create(), validate: () => false }; },
    };
  }
  const original = create();
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: path.join(root, 'home'), builtinPlugins: [original] });
  await runtime.refresh();
  const owner = runtime.createPluginDeletionOwner({ pluginName: 'held', pluginPath: original.path });
  await owner.drain();
  const errors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    await assert.rejects(owner.finish('cancelled'), error => {
      errors.push((error as Error).message);
      assert.equal((error as Error & { code: string }).code, 'result_unknown');
      return true;
    });
    await runtime.refresh(); assert.deepEqual(runtime.snapshot(), []);
    assert.equal(runtime.createView().lookupRouter('resource'), undefined);
  }
  let disposeError: string | null = null;
  try { await runtime.dispose(); } catch (error) { disposeError = (error as Error).message; }
  const receipt = { allocated, resources: [...resources].map(([id, resource]) => ({ id, ...resource })), errors,
    disposalError: disposeError, lifecycleState: runtime.lifecycleState,
    admissionRefusedAfterFailures: true, unclosedCandidates: [...resources].filter(([id, r]) => id > 1 && !r.closed).length,
    contract: 'Unconfirmed allocated candidates remain original-owner obligations;disposal must not confirm while they remain live.',
    wholeFacetPass: false };
  fs.writeFileSync(path.join(root, 'cleanup-retention.json'), JSON.stringify(receipt, null, 2));
  assert.ok(disposeError, 'Runtime disposal falsely confirmed after allocated candidate cleanup refused');
});
