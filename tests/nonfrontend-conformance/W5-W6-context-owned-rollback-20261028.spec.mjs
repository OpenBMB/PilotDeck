import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.ts';
import { ProjectRuntimeRegistry } from '../../src/cli/ProjectRuntimeRegistry.ts';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

for (const kind of ['error', 'false']) {
  test(`W5 actual project Context rollback retains ${kind} refusal and waits another owned resource`, async () => {
    const root = await mkdtemp(join(process.env.TMPDIR, 'w5-context-owned-'));
    await writeFile(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models: { test: {} }\n');
    const entered = deferred(), release = deferred();
    const primary = new Error('Original late project construction failure');
    const refusal = kind === 'error' ? new Error('Original selected compaction refusal') : false;
    let instructionDisposals = 0, spillDisposals = 0, compactionDisposals = 0, lspDisposals = 0;
    let modelCalls = 0, titleCalls = 0;
    const instruction = { async readText() { return ''; }, async readDirectory() { return []; },
      dispose() { instructionDisposals++; } };
    const spill = { async writeTextIfAbsent() { return { created: true }; },
      async copyFileIfAbsent() { return { created: true }; }, dispose() { spillDisposals++; } };
    const compaction = { async buildPostCompactMessages() { return []; },
      truncateHeadPreservingCheckpoint() {}, dispose() { compactionDisposals++; throw refusal; } };
    const lsp = { registerProvider() {}, async query() { return []; }, async dispose() {
      lspDisposals++; entered.resolve(); await release.promise;
    } };
    const authority = new PluginContributionAuthority(join(root, 'authority.sqlite'));
    const registry = new ProjectRuntimeRegistry({ pluginContributionAuthority: authority,
      fallbackProjectRoot: root, pilotHome: root,
      env: { PILOT_HOME: root, HOME: root, PILOTDECK_TELEMETRY_ENABLED: '0' },
      permissionMode: 'bypassPermissions', permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000,
      now: () => new Date(), telemetry: {}, sessionCatalog: { list: async () => [] }, continuations: {},
      builtinPlugins: [], buildBrowserUseArgs: args => args,
      contextStorage: { instructionStorage: instruction, toolResultSpill: spill },
      compactionProviderFactory: () => compaction, lspServiceFactory: () => lsp,
      sessionTitleProviderFactory() { titleCalls++; throw primary; },
      modelFactory: () => ({ async *stream() { modelCalls++; assert.fail('No model effect'); },
        async complete() { modelCalls++; assert.fail('No model effect'); },
        getCapabilities: () => ({ maxContextTokens: 128000, maxOutputTokens: 8192, supportsToolUse: true }),
        getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai',
        getProviderBaseUrl: () => undefined }),
    });
    let disposal;
    try {
      assert.throws(() => registry.resolve(root), error => error === primary);
      const bundle = [...registry.resourceBundles][0];
      assert.ok(bundle);
      const before = bundle.getModuleAssemblySnapshot();
      const selected = [instruction, spill, compaction, lsp].map(value => {
        const bindings = before.bindings.filter(binding => binding.value === value);
        assert.equal(bindings.length, 1);
        const record = bindings[0].record;
        assert.ok(before.records.includes(record));
        const owner = before.ownership.find(relation => relation.member === record)?.owner;
        assert.ok(owner);
        assert.equal(owner.moduleId, 'ProjectRuntimeResourcesBundle');
        return { value, record, owner };
      });
      assert.match(selected[0].record.lifecycle.dispose, /Caller retains provider disposal/);
      assert.match(selected[1].record.lifecycle.dispose, /Caller retains provider disposal/);
      await entered.promise;
      assert.equal(compactionDisposals, 1);
      assert.equal(lspDisposals, 1);
      let settled = false;
      disposal = registry.disposeProjectRuntimes();
      const observed = disposal.then(() => { settled = true; return undefined; }, error => {
        settled = true; return error;
      });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(settled, false, 'Registry disposal returned before selected LSP drain');
      assert.equal(registry.disposeProjectRuntimes(), disposal);
      for (const { value, record, owner } of selected) {
        const held = bundle.getModuleAssemblySnapshot();
        assert.ok(held.bindings.some(binding => binding.value === value && binding.record === record));
        assert.ok(held.ownership.some(relation => relation.owner === owner && relation.member === record));
      }
      assert.equal(instructionDisposals, 0); assert.equal(spillDisposals, 0);
      release.resolve();
      const failure = await observed;
      assert.ok(failure instanceof AggregateError);
      assert.equal(failure.cause, primary);
      assert.deepEqual(failure.errors, [primary, refusal]);
      const after = bundle.getModuleAssemblySnapshot();
      for (const { value, record } of selected) {
        assert.ok(after.bindings.some(binding => binding.value === value && binding.record === record));
      }
      assert.ok(registry.resourceBundles.has(bundle));
      assert.equal(compactionDisposals, 1); assert.equal(lspDisposals, 1);
      assert.equal(instructionDisposals, 0); assert.equal(spillDisposals, 0);
      await assert.rejects(registry.disposeProjectRuntimes(), error => error === failure);
      assert.throws(() => registry.resolve(root), /disposed/);
      assert.equal(modelCalls, 0); assert.equal(titleCalls, 1);
      assert.throws(() => authority.releaseAfterDrain(), { code: 'result_unknown' });
      console.log('W5_CONTEXT_OWNED ' + JSON.stringify({ kind, selected: selected.map(item => item.record.moduleId),
        compactionDisposals, lspDisposals, instructionDisposals, spillDisposals, modelCalls, titleCalls,
        primaryIdentity: failure.cause === primary, refusalIdentity: failure.errors[1] === refusal,
        retainedBundle: registry.resourceBundles.has(bundle), synchronousConstructionThrow: true }));
    } finally {
      release.resolve();
      await (disposal ?? registry.disposeProjectRuntimes()).catch(() => {});
      await rm(root, { recursive: true, force: true });
    }
  });
}
