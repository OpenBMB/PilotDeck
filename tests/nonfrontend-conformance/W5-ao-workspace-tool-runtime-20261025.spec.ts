import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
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

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const handleOf = (ctx: WorkspaceRunContext) => ctx.handle;

test('W5 actual AO workspace ToolRuntime schema selection unavailable provider and retired native snapshot keep original identities', async () => {
  const home = await mkdtemp(join(root!, 'ao-workspace-tool-runtime-')), projectKey = join(home, 'project');
  await mkdir(projectKey); await writeFile(join(projectKey, 'original.txt'), 'Original source\n');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const native = new SnapshotCopyProvider({ baseDir: storage.paths.snapshotsDir, maxBytes: 1024 * 1024 });
  const providers = new WorkspaceProviderRegistry(); providers.add(native);
  const contexts = new AlwaysOnRunContextRegistry(), now = new Date('2026-10-25T00:00:00Z');
  const ctx: WorkspaceRunContext = { kind: 'workspace', sessionKey: 'original-session', runId: 'original-run', planTitle: 'Original plan',
    projectKey, paths: storage.paths, workspaceRegistry: providers, stateStore: storage.stateStore, cycleStore: storage.cycleStore, now: () => now };
  contexts.register(ctx); const tool = createAlwaysOnWorkspaceTool({ runContexts: contexts });
  const registry = new ToolRegistry(); registry.register(tool);
  const caller = { strategy: 'auto' }, selected = { strategy: 'snapshot-copy' };
  let decisions = 0, prepares = 0;
  const runtime = new ToolRuntime(registry, { async decide(_tool, _input, _ctx, id) { decisions++;
    return { type: 'allow', reason: { type: 'runtime', message: 'controlled selection' }, ...(id === 'prepare' ? { updatedInput: selected } : {}) }; } });
  const context: PilotDeckToolRuntimeContext = { sessionId: ctx.sessionKey, turnId: 'original-turn', cwd: projectKey,
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
  const execute = (id: string, input: unknown) => runtime.execute({ id, name: 'AlwaysOnPrepareWorkspace', input }, context);
  const entered = deferred(), release = deferred(), prepare = native.prepare.bind(native);
  native.prepare = async input => { prepares++; assert.deepEqual(input, { projectRoot: projectKey, runId: 'original-run', planTitle: 'Original plan' });
    entered.resolve(); await release.promise; return prepare(input); };
  let pending: ReturnType<typeof execute> | undefined;
  try {
    const invalid = await execute('invalid', { strategy: 'invalid' }); assert.equal(invalid.type, 'error');
    if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
    assert.equal(decisions, 0); assert.equal(prepares, 0);
    const unavailable = await execute('unavailable', { strategy: 'git-worktree' }); assert.equal(unavailable.type, 'error');
    if (unavailable.type === 'error') { assert.equal(unavailable.error.code, 'tool_execution_failed'); assert.equal(unavailable.error.message, 'workspace strategy "git-worktree" is not available.'); }
    assert.equal(decisions, 1); assert.equal(prepares, 0); assert.equal(handleOf(ctx), undefined);
    pending = execute('prepare', caller); await entered.promise; assert.equal(handleOf(ctx), undefined);
    caller.strategy = 'git-worktree'; selected.strategy = 'git-worktree'; release.resolve();
    const result = await pending, handle = handleOf(ctx); assert.ok(handle);
    assert.equal(result.type, 'success'); assert.equal(result.toolCallId, 'prepare'); assert.equal(result.toolName, tool.name);
    if (result.type !== 'success') assert.fail('Expected prepared snapshot');
    assert.deepEqual(result.data, { ok: true, strategy: 'snapshot-copy', cwd: handle.cwd, reused: false });
    assert.deepEqual(result.metadata, { runId: 'original-run' });
    assert.equal(handle.runId, 'original-run'); assert.equal(handle.projectKey, projectKey);
    assert.equal(await readFile(join(handle.cwd, 'original.txt'), 'utf8'), 'Original source\n');
    const duplicate = await execute('duplicate', { strategy: 'auto' }); assert.equal(duplicate.type, 'error');
    if (duplicate.type === 'error') { assert.equal(duplicate.error.code, 'tool_execution_failed'); assert.match(duplicate.error.message, /workspace_already_prepared/); }
    contexts.unregister(ctx.sessionKey);
    const retired = await execute('retired', { strategy: 'auto' }); assert.equal(retired.type, 'error');
    if (retired.type === 'error') { assert.equal(retired.error.code, 'tool_execution_failed'); assert.match(retired.error.message, /outside of an Always-On workspace turn/); }
    assert.equal(prepares, 1); assert.equal(decisions, 4); assert.equal(handleOf(ctx), handle);
    assert.deepEqual(await readdir(projectKey), ['original.txt']); assert.equal(await readFile(join(projectKey, 'original.txt'), 'utf8'), 'Original source\n');
    assert.equal((await storage.stateStore.read(now)).activeWorkCycleId, undefined);
  } finally {
    release.resolve(); await pending; contexts.unregister(ctx.sessionKey); registry.dispose();
    const handle = handleOf(ctx); if (handle) await native.dispose(handle, { keep: false });
  }
});
