import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type DiscoveryRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import type { PermissionDecisionPort } from '../../src/permission/PermissionDecisionPort.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-25T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function fixture() {
  const home = await mkdtemp(join(root!, 'ao-tool-runtime-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), store = new DiscoveryPlanStore(paths);
  const contexts = new AlwaysOnRunContextRegistry();
  const ctx: DiscoveryRunContext = { kind: 'discovery', sessionKey: 'discovery-session', runId: 'original-parent',
    projectKey, paths, startedAt: now, planStore: store, planCallCount: 0 };
  contexts.register(ctx);
  const tool = createAlwaysOnDiscoveryPlanTool({ runContexts: contexts, now: () => now });
  const registry = new ToolRegistry(); registry.register(tool);
  const context: PilotDeckToolRuntimeContext = { sessionId: ctx.sessionKey, turnId: 'original-turn', cwd: projectKey,
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
  const command = (id: string) => ({ title: id + ' title', summary: id + ' summary', rationale: id + ' rationale', dedupeKey: id,
    content: `# ${id} plan\n> Always-On Discovery Plan\n> id: ${id}\n> sourceRunId: original-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: ${id}\n\n## Summary\nLocal summary.\n\n## Rationale\nLocal rationale.\n\n## Context Signals\n- Local signal.\n\n## Proposed Change\nUpdate the local fixture.\n\n## Execution Steps\n1. Update the local fixture.\n\n## Verification\n- Run the focused assertion.\n` });
  return { home, paths, store, contexts, ctx, tool, registry, context, command };
}

test('W5 actual ToolRuntime preserves permission-selected AO plan command through native wait and wraps quota refusal', async () => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const original = f.command('caller'), selected = f.command('selected'), owned = structuredClone(selected);
  let decisions = 0, writes = 0, upserts = 0;
  const permission: PermissionDecisionPort = { async decide(tool, input, context, callId) {
    decisions++; assert.equal(tool, f.tool); assert.equal(context.sessionId, f.ctx.sessionKey);
    assert.equal(callId, decisions === 1 ? 'original-call' : 'quota-call');
    if (decisions === 1) assert.equal(input, original);
    return { type: 'allow', reason: { type: 'runtime', message: 'selected input' }, updatedInput: selected };
  } };
  const runtime = new ToolRuntime(f.registry, permission), write = f.store.writePlanMarkdown.bind(f.store), upsert = f.store.upsert.bind(f.store);
  f.store.writePlanMarkdown = async (id, body) => { writes++; entered.resolve(); await release.promise; return write(id, body); };
  f.store.upsert = async record => { upserts++; return upsert(record); };
  const pending = runtime.execute({ id: 'original-call', name: 'AlwaysOnDiscoveryPlan', input: original }, f.context);
  try {
    await entered.promise;
    assert.equal(f.ctx.plan, undefined); assert.equal(upserts, 0);
    assert.deepEqual((await new DiscoveryPlanStore(f.paths).readIndex()).plans, []);
    Object.assign(original, { title: 'late caller', content: 'late invalid caller body' });
    Object.assign(selected, { title: 'late selected', summary: 'late', rationale: 'late', dedupeKey: 'late', content: 'late invalid selected body' });
    release.resolve(); const result = await pending;
    assert.equal(result.type, 'success'); assert.equal(result.toolCallId, 'original-call'); assert.equal(result.toolName, f.tool.name);
    if (result.type !== 'success') assert.fail('Expected successful plan result');
    assert.equal(result.metadata?.runId, 'original-parent');
    const cold = new DiscoveryPlanStore(f.paths), record = await cold.getRecord('selected');
    assert.deepEqual(result.data, { ok: true, planId: 'selected', planFilePath: record?.planFilePath, dedupeKey: 'selected' });
    assert.equal(record?.title, owned.title); assert.equal(record?.summary, owned.summary);
    assert.equal(record?.rationale, owned.rationale); assert.equal(record?.dedupeKey, owned.dedupeKey);
    assert.equal(await cold.readPlanMarkdown('selected'), owned.content); assert.equal(await cold.getRecord('caller'), undefined);
    assert.equal(writes, 1); assert.equal(upserts, 1); assert.equal(f.ctx.planCallCount, 1);
    const bytes = await readFile(f.paths.planIndexFile), mtime = (await stat(f.paths.planIndexFile)).mtimeMs;
    const quota = await runtime.execute({ id: 'quota-call', name: f.tool.name, input: f.command('second') }, f.context);
    assert.equal(quota.type, 'error');
    if (quota.type === 'error') { assert.equal(quota.error.code, 'tool_execution_failed'); assert.match(quota.error.message, /plan_quota_exhausted/); }
    assert.equal(f.ctx.planCallCount, 2); assert.equal(decisions, 2); assert.equal(writes, 1); assert.equal(upserts, 1);
    assert.ok((await readFile(f.paths.planIndexFile)).equals(bytes)); assert.equal((await stat(f.paths.planIndexFile)).mtimeMs, mtime);
  } finally { release.resolve(); await pending; f.contexts.unregister(f.ctx.sessionKey); f.registry.dispose(); }
});

test('W5 actual ToolRuntime schema refusal precedes permission and late allow cannot enter retired AO context', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(); let decisions = 0, writes = 0, upserts = 0;
  const runtime = new ToolRuntime(f.registry, { async decide() {
    decisions++; entered.resolve(); await release.promise;
    return { type: 'allow', reason: { type: 'runtime', message: 'late allow' } };
  } });
  const write = f.store.writePlanMarkdown.bind(f.store), upsert = f.store.upsert.bind(f.store);
  f.store.writePlanMarkdown = async (...args) => { writes++; return write(...args); };
  f.store.upsert = async record => { upserts++; return upsert(record); };
  const invalid = await runtime.execute({ id: 'invalid-call', name: f.tool.name, input: { ...f.command('invalid'), title: 7 } }, f.context);
  assert.equal(invalid.type, 'error'); if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
  assert.equal(decisions, 0); assert.equal(f.ctx.planCallCount, 0);
  const pending = runtime.execute({ id: 'retired-call', name: f.tool.name, input: f.command('retired') }, f.context);
  try {
    await entered.promise; f.contexts.unregister(f.ctx.sessionKey); release.resolve();
    const result = await pending;
    assert.equal(result.type, 'error'); assert.equal(result.toolCallId, 'retired-call'); assert.equal(result.toolName, f.tool.name);
    if (result.type === 'error') { assert.equal(result.error.code, 'tool_execution_failed'); assert.match(result.error.message, /outside of an Always-On discovery turn/); }
    assert.equal(decisions, 1); assert.equal(writes, 0); assert.equal(upserts, 0); assert.equal(f.ctx.planCallCount, 0);
    assert.equal(f.ctx.plan, undefined); assert.deepEqual((await new DiscoveryPlanStore(f.paths).readIndex()).plans, []);
  } finally { release.resolve(); await pending; f.contexts.unregister(f.ctx.sessionKey); f.registry.dispose(); }
});
