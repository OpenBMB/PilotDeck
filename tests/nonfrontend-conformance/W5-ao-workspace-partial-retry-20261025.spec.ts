import assert from 'node:assert/strict';
import childProcess, { type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs, { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type WorkspaceRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { createAlwaysOnWorkspaceTool } from '../../src/always-on/tool/AlwaysOnWorkspaceTool.js';
import { WorkspaceProviderRegistry } from '../../src/always-on/workspace/WorkspaceProviderRegistry.js';
import { SnapshotCopyProvider } from '../../src/always-on/workspace/SnapshotCopyProvider.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }
const handleOf = (ctx: WorkspaceRunContext) => ctx.handle;

test('W5 AO workspace ToolRuntime partial native fallback copy refusal leaves destination merged by explicit retry', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT); assert.equal(process.platform, 'darwin');
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-workspace-partial-')), projectKey = join(home, 'project');
  await mkdir(projectKey); await writeFile(join(projectKey, 'original.txt'), 'Original retained source\n');
  await writeFile(join(projectKey, 'removed-before-retry.txt'), 'Copied before original refusal\n');
  const originalBytes = await readFile(join(projectKey, 'original.txt'));
  const originalMtime = (await stat(join(projectKey, 'original.txt'), { bigint: true })).mtimeNs;
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const native = new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 });
  const providers = new WorkspaceProviderRegistry(); providers.add(native);
  const contexts = new AlwaysOnRunContextRegistry(), now = new Date('2026-10-25T03:00:00Z');
  const ctx: WorkspaceRunContext = { kind: 'workspace', sessionKey: 'partial-session', runId: 'partial-run', planTitle: 'Partial copy',
    projectKey, paths: storage.paths, workspaceRegistry: providers, stateStore: storage.stateStore, cycleStore: storage.cycleStore, now: () => now };
  contexts.register(ctx);
  const tool = createAlwaysOnWorkspaceTool({ runContexts: contexts }), registry = new ToolRegistry(); registry.register(tool);
  const tools = new ToolRuntime(registry, { async decide() { return { type: 'allow', reason: { type: 'runtime', message: 'controlled workspace admission' } }; } });
  const context: PilotDeckToolRuntimeContext = { sessionId: ctx.sessionKey, turnId: 'partial-turn', cwd: projectKey,
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
  const execute = (id: string) => tools.execute({ id, name: 'AlwaysOnPrepareWorkspace', input: { strategy: 'auto' } }, context);
  const target = join(storage.paths.snapshotsDir, ctx.runId), entered = gate(), release = gate();
  const nativeCp = fs.promises.cp, nativeSpawn = childProcess.spawn;
  const refusal = Object.assign(new Error('original partial workspace fallback EIO'), { code: 'EIO' });
  let fastCopyRefusals = 0, fallbackCopies = 0;
  childProcess.spawn = ((...args: Parameters<typeof childProcess.spawn>) => {
    if (args[0] === 'cp') {
      fastCopyRefusals++;
      const child = Object.assign(new EventEmitter(), { stdout: null, stderr: null });
      queueMicrotask(() => child.emit('close', 1));
      return child as unknown as ChildProcess;
    }
    return nativeSpawn(...args);
  }) as typeof childProcess.spawn;
  fs.promises.cp = (async (...args: Parameters<typeof fs.promises.cp>) => {
    fallbackCopies++;
    assert.equal(String(args[0]), projectKey); assert.equal(String(args[1]), target);
    await mkdir(target, { recursive: true });
    await nativeCp(join(projectKey, 'removed-before-retry.txt'), join(target, 'removed-before-retry.txt'));
    entered.resolve(); await release.promise; throw refusal;
  }) as typeof fs.promises.cp;
  syncBuiltinESMExports();
  const pending = execute('partial-copy'), observed = Promise.allSettled([pending]);
  let clean: Awaited<ReturnType<typeof native.prepare>> | undefined;
  try {
    await entered.promise;
    assert.equal(handleOf(ctx), undefined); assert.equal(fallbackCopies, 1);
    assert.equal(await readFile(join(target, 'removed-before-retry.txt'), 'utf8'), 'Copied before original refusal\n');
    assert.equal(existsSync(join(target, 'original.txt')), false);
    release.resolve();
    const failed = await pending; assert.equal(failed.type, 'error');
    if (failed.type !== 'error') assert.fail('Expected wrapped copy refusal');
    assert.equal(failed.error.code, 'tool_execution_failed'); assert.equal(failed.error.message, refusal.message);
    assert.equal(failed.toolCallId, 'partial-copy'); assert.equal(failed.toolName, tool.name);
    assert.equal(handleOf(ctx), undefined); assert.deepEqual(await readdir(target), ['removed-before-retry.txt']);
    const partialMtime = (await stat(join(target, 'removed-before-retry.txt'), { bigint: true })).mtimeNs;
    assert.equal(fastCopyRefusals, 1); assert.equal(fallbackCopies, 1);
    for (const file of [storage.paths.stateFile, storage.paths.cycleIndexFile, storage.paths.runHistoryFile, storage.paths.eventsFile]) assert.equal(existsSync(file), false);
    // Change only the fixture source between the failed operation and explicit retry.
    await rm(join(projectKey, 'removed-before-retry.txt'));
    await writeFile(join(projectKey, 'added-before-retry.txt'), 'New source at explicit retry\n');
    fs.promises.cp = nativeCp; syncBuiltinESMExports();
    const retry = await execute('explicit-retry'), handle = handleOf(ctx); assert.ok(handle);
    assert.equal(retry.type, 'success');
    if (retry.type !== 'success') assert.fail('Expected explicit retry success');
    assert.deepEqual(retry.data, { ok: true, strategy: 'snapshot-copy', cwd: target, reused: false });
    assert.deepEqual(retry.metadata, { runId: ctx.runId }); assert.equal(handle.metadata.copyStrategy, 'fs.cp');
    assert.deepEqual(await readdir(target), ['added-before-retry.txt', 'original.txt', 'removed-before-retry.txt']);
    assert.equal((await stat(join(target, 'removed-before-retry.txt'), { bigint: true })).mtimeNs, partialMtime);
    assert.deepEqual(await readFile(join(target, 'original.txt')), originalBytes);
    assert.equal(await readFile(join(target, 'added-before-retry.txt'), 'utf8'), 'New source at explicit retry\n');
    clean = await native.prepare({ projectRoot: projectKey, runId: 'clean-control', planTitle: 'Clean source control' });
    assert.deepEqual(await readdir(clean.cwd), ['added-before-retry.txt', 'original.txt']);
    assert.equal(clean.metadata.copyStrategy, 'fs.cp');
    assert.deepEqual(await readFile(join(projectKey, 'original.txt')), originalBytes);
    assert.equal((await stat(join(projectKey, 'original.txt'), { bigint: true })).mtimeNs, originalMtime);
    const duplicate = await execute('duplicate'); assert.equal(duplicate.type, 'error');
    if (duplicate.type === 'error') assert.match(duplicate.error.message, /workspace_already_prepared/);
    assert.equal(fastCopyRefusals, 3); assert.equal(fallbackCopies, 1);
    for (const file of [storage.paths.stateFile, storage.paths.cycleIndexFile, storage.paths.runHistoryFile, storage.paths.eventsFile]) assert.equal(existsSync(file), false);
    t.diagnostic(JSON.stringify({ controlledFastCopyRefusals: fastCopyRefusals, actualPartialFileCopied: true,
      refusal: failed.error.message, failedHandlePublished: false, automaticRetry: false,
      explicitRetry: 'success', reportedReused: false, removedSourceFileRetainedInRetryDestination: true,
      cleanControlContainsRemovedFile: false, sourceOriginalUnchanged: true, durableCycleOrStateWrites: 0 }));
  } finally {
    release.resolve(); await observed; fs.promises.cp = nativeCp; childProcess.spawn = nativeSpawn; syncBuiltinESMExports();
    contexts.unregister(ctx.sessionKey); registry.dispose();
    const handle = handleOf(ctx); if (handle) await native.dispose(handle, { keep: false });
    else await rm(target, { recursive: true, force: true });
    if (clean) await native.dispose(clean, { keep: false });
  }
});
