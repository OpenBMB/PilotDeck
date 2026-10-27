import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type WorkspaceRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { createAlwaysOnWorkspaceTool } from '../../src/always-on/tool/AlwaysOnWorkspaceTool.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const handleOf = (ctx: WorkspaceRunContext) => ctx.handle;
async function fixture() {
  const home = await mkdtemp(join(root!, 'workspace-tool-')), projectKey = join(home, 'project');
  await mkdir(projectKey); await writeFile(join(projectKey, 'original.txt'), 'Original source\n');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const native = new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 });
  const providers = new WorkspaceProviderRegistry(); providers.add(native);
  const registry = new AlwaysOnRunContextRegistry();
  const ctx: WorkspaceRunContext = { kind: 'workspace', sessionKey: 'session', runId: 'original-run', planTitle: 'Original plan',
    projectKey, paths: storage.paths, workspaceRegistry: providers, stateStore: storage.stateStore, cycleStore: storage.cycleStore,
    now: () => new Date('2026-10-23T00:00:00Z') };
  registry.register(ctx); const tool = createAlwaysOnWorkspaceTool({ runContexts: registry });
  return { home, projectKey, storage, native, providers, registry, ctx, tool };
}

test('W5 4160 auto and explicit workspace preparation refusals retain exact reason then explicit retry creates native snapshot', async () => {
  for (const strategy of ['auto', 'snapshot-copy'] as const) for (const reason of [new Error('original provider refusal'), undefined]) {
    const f = await fixture(), entered = deferred(), release = deferred(); let prepares = 0;
    const prepare = f.native.prepare.bind(f.native);
    f.native.prepare = async input => {
      prepares++; assert.deepEqual(input, { projectRoot: f.projectKey, runId: 'original-run', planTitle: 'Original plan' });
      if (prepares === 1) { entered.resolve(); await release.promise; throw reason; }
      return prepare(input);
    };
    const execute = () => f.tool.execute({ strategy }, { sessionId: 'session' } as never);
    const pending = execute(), rejected = assert.rejects(pending, error => Object.is(error, reason));
    try {
      await entered.promise; assert.equal(handleOf(f.ctx), undefined);
      release.resolve(); await rejected; assert.equal(handleOf(f.ctx), undefined); assert.equal(prepares, 1);
      const result = await execute(), handle = handleOf(f.ctx); assert.ok(handle);
      assert.equal(result.data?.cwd, handle.cwd); assert.equal(result.data?.strategy, 'snapshot-copy');
      assert.equal(result.data?.reused, false); assert.equal(prepares, 2);
      assert.equal(await readFile(join(handle.cwd, 'original.txt'), 'utf8'), 'Original source\n');
      await assert.rejects(execute(), /workspace_already_prepared/); assert.equal(prepares, 2);
      assert.equal((await f.storage.stateStore.read(f.ctx.now())).activeWorkCycleId, undefined);
    } finally {
      release.resolve(); await pending.catch(() => undefined); f.registry.unregister('session');
      const handle = handleOf(f.ctx); if (handle) await f.native.dispose(handle, { keep: false });
    }
  }
});

test('W5 4160 admitted workspace preparation completes after context retirement while next admission refuses', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(); let prepares = 0;
  const prepare = f.native.prepare.bind(f.native);
  f.native.prepare = async input => { prepares++; entered.resolve(); await release.promise; return prepare(input); };
  const pending = f.tool.execute({ strategy: 'snapshot-copy' }, { sessionId: 'session' } as never);
  try {
    await entered.promise; f.registry.unregister('session');
    await assert.rejects(f.tool.execute({ strategy: 'auto' }, { sessionId: 'session' } as never), /outside of an Always-On workspace turn/);
    assert.equal(prepares, 1); assert.equal(handleOf(f.ctx), undefined);
    release.resolve(); const result = await pending, handle = handleOf(f.ctx); assert.ok(handle);
    assert.equal(result.data?.cwd, handle.cwd); assert.deepEqual(f.registry.list(), []);
    assert.equal(await readFile(join(handle.cwd, 'original.txt'), 'utf8'), 'Original source\n');
    assert.deepEqual(await readdir(f.projectKey), ['original.txt']);
    assert.equal(await readFile(join(f.projectKey, 'original.txt'), 'utf8'), 'Original source\n');
    assert.equal(prepares, 1);
  } finally {
    release.resolve(); await pending; f.registry.unregister('session');
    const handle = handleOf(f.ctx); if (handle) await f.native.dispose(handle, { keep: false });
  }
});
