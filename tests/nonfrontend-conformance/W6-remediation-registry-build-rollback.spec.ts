import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ProjectRuntimeRegistry, type ProjectRuntimeRegistryOptions } from "../../src/cli/ProjectRuntimeRegistry.js";

for (const cleanupFails of [false, true]) {
  test(`real project LSP factory rollback ${cleanupFails ? 'retains failure' : 'drains'} before registry close`, async (t) => {
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "registry-build-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
`);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const cleanup = new Error("original LSP rollback failed");
    let factories = 0; let disposals = 0;
    const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
      now: () => new Date(), sessionCatalog: { list: async () => [] }, buildBrowserUseArgs: args => args,
      continuations: {}, telemetry: {}, builtinPlugins: [],
      lspServiceFactory: () => {
        factories++;
        return { registerProvider() {}, async dispose() {
          disposals++; entered(); await gate; if (cleanupFails) throw cleanup;
        } };
      },
    } as unknown as ProjectRuntimeRegistryOptions);
    let primary: unknown;
    try { registry.resolve(root); } catch (error) { primary = error; }
    assert.match((primary as Error)?.message ?? "", /LspService is missing query/);
    await started;
    assert.throws(() => registry.resolve(root), /rollback has not completed successfully/);
    let settled = false;
    const closing = registry.disposeProjectRuntimes().then(() => { settled = true; }, error => { settled = true; return error; });
    await new Promise<void>(resolve => setImmediate(resolve));
    const early = settled;
    release();
    const failure = await closing;
    assert.equal(early, false, "registry close must await acquired LSP cleanup");
    assert.equal(factories, 1); assert.equal(disposals, 1);
    if (cleanupFails) {
      assert.ok(failure instanceof AggregateError);
      assert.ok(failure.errors.includes(primary)); assert.ok(failure.errors.includes(cleanup));
      assert.equal(await registry.disposeProjectRuntimes().catch(error => error), failure);
    } else assert.equal(failure, undefined);
  });
}
