import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectSessionRuntimeBundle, type ProjectSessionRuntimeBundleOptions } from '../../src/cli/ProjectSessionRuntimeBundle.js';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

for (const cleanupFails of [false, true]) test(`W5 1790 native plugin lease rollback ${cleanupFails ? 'failure retains original causes and drains remaining owners' : 'holds failed project session composition until exact lease release'}`, async () => {
  const home = await mkdtemp(join(root!, 'plugin-composition-'));
  const lifecycle: string[] = [], original = new Error('original router admission failure');
  let enter!: () => void, release!: () => void, disposed = 0;
  const entered = new Promise<void>(resolve => { enter = resolve; }), gate = new Promise<void>(resolve => { release = resolve; });
  const native = new PluginRuntime({ projectRoot: home, pilotHome: join(home, 'home'), builtinPlugins: [{
    name: 'original-plugin', path: join(home, 'builtin'), source: 'builtin', manifest: { name: 'original-plugin', version: '1' },
    async dispose() { disposed++; },
  }] });
  let captured: ReturnType<PluginRuntime['acquireSessionContributions']> | undefined;
  const bundle = new ProjectSessionRuntimeBundle({
    context: { sessionKey: 'original-session', projectKey: home, channelKey: 'local' },
    runtime: {
      snapshot: { config: {} },
      pluginRuntime: {
        refresh: () => native.refresh(),
        acquireSessionContributions() {
          lifecycle.push('plugin.acquire'); captured = native.acquireSessionContributions();
          return { ...captured, release: async () => {
            lifecycle.push('plugin.release.enter'); enter(); await gate;
            await captured!.release(); lifecycle.push('plugin.release.done');
            if (cleanupFails) throw false;
          } };
        },
      },
      routerSessionCustomRouters: { register() { lifecycle.push('router.register'); throw original; } },
    },
    acquireRuntimeLease() { lifecycle.push('project.acquire'); return async () => { lifecycle.push('project.release'); }; },
    acquirePermissionRuleSet() { lifecycle.push('permission.acquire'); return { rules: { allow: [] }, release() { lifecycle.push('permission.release'); } }; },
  } as unknown as ProjectSessionRuntimeBundleOptions);
  let settled = false, ownerDrained = false;
  const result = bundle.compose().then(value => { settled = true; return { value, error: undefined }; }, error => { settled = true; return { value: undefined, error }; });
  let disposal: Promise<void> | undefined;
  try {
    await entered; assert.ok(captured);
    assert.equal(native.snapshot()[0]?.name, 'original-plugin');
    assert.equal(captured.generation, native.generation);
    disposal = native.dispose(); void disposal.then(() => { ownerDrained = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false); assert.equal(ownerDrained, false); assert.equal(disposed, 0);
    assert.deepEqual(lifecycle, ['project.acquire', 'permission.acquire', 'plugin.acquire', 'router.register', 'plugin.release.enter']);
    release(); const outcome = await result; assert.equal(outcome.value, undefined);
    await disposal; assert.equal(disposed, 1); assert.equal(native.lifecycleState, 'disposed');
    assert.deepEqual(lifecycle.slice(-3), ['plugin.release.done', 'permission.release', 'project.release']);
    if (cleanupFails) {
      assert.ok(outcome.error instanceof AggregateError);
      assert.ok('code' in outcome.error); assert.equal(outcome.error.code, 'result_unknown');
      assert.equal(outcome.error.cause, original); assert.equal(outcome.error.errors[0], original);
      const cleanup = outcome.error.errors[1]; assert.ok(cleanup instanceof Error);
      assert.match(cleanup.message, /Failed to release plugin contribution lease/); assert.equal(cleanup.cause, false);
    } else assert.equal(outcome.error, original);
    await captured.release(); await native.dispose(); assert.equal(disposed, 1);
  } finally { release(); await result; await captured?.release(); await disposal; await native.dispose(); }
});
