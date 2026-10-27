import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ProjectRuntimeRegistry, type ProjectRuntimeRegistryOptions } from '../../src/cli/ProjectRuntimeRegistry.js';
import { LspService } from '../../src/lsp/runtime/LspService.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

for (const outcome of ['success', 'failure'] as const) {
  test(`W6 CLI explicit resolve retry after original rollback ${outcome} retains acquisition ownership`, async () => {
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'registry-retry-'));
    const entered = deferred<void>(); const release = deferred<void>();
    const cleanup = new Error('original rollback refusal');
    let factories = 0; let invalidDisposals = 0; let healthyDisposals = 0;
    const healthy = new LspService(); const disposeHealthy = healthy.dispose.bind(healthy);
    healthy.dispose = async () => { healthyDisposals++; await disposeHealthy(); };
    let registry: ProjectRuntimeRegistry | undefined;
    try {
      await writeFile(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }\n');
      registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root,
        env: { PILOT_HOME: root }, now: () => new Date(), sessionCatalog: { list: async () => [] },
        buildBrowserUseArgs: (args: string[]) => args, continuations: {}, telemetry: {}, builtinPlugins: [],
        lspServiceFactory: () => {
          if (++factories > 1) return healthy;
          return { registerProvider() {}, async dispose() {
            invalidDisposals++; entered.resolve(); await release.promise;
            if (outcome === 'failure') throw cleanup;
          } };
        },
      } as unknown as ProjectRuntimeRegistryOptions);
      let primary: unknown;
      try { registry.resolve(root); } catch (error) { primary = error; }
      assert.match((primary as Error).message, /LspService is missing query/);
      await entered.promise;
      assert.throws(() => registry!.resolve(root), /rollback has not completed successfully/);
      assert.equal(factories, 1); assert.equal(invalidDisposals, 1);
      release.resolve(); await tick();
      if (outcome === 'success') {
        const recovered = registry.resolve(root);
        assert.equal(recovered.runtimeState, 'active'); assert.equal(recovered.projectRoot, root);
        assert.equal(registry.resolve(root), recovered);
        assert.equal(factories, 2); assert.equal(invalidDisposals, 1);
        const closing = registry.disposeProjectRuntimes();
        assert.equal(registry.disposeProjectRuntimes(), closing); await closing;
        assert.equal(healthyDisposals, 1);
      } else {
        assert.throws(() => registry!.resolve(root), /rollback has not completed successfully/);
        assert.equal(factories, 1); assert.equal(healthyDisposals, 0);
        const closing = registry.disposeProjectRuntimes();
        assert.equal(registry.disposeProjectRuntimes(), closing);
        await assert.rejects(closing, (error: AggregateError) => error.errors[0] === primary && error.errors[1] === cleanup);
        assert.equal(registry.disposeProjectRuntimes(), closing);
      }
      assert.equal(invalidDisposals, 1);
      assert.throws(() => registry!.resolve(root), /disposed/);
    } finally {
      release.resolve(); await registry?.disposeProjectRuntimes().catch(() => {});
      await disposeHealthy(); await rm(root, { recursive: true, force: true });
    }
  });
}
