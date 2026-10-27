import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type ReportRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { DiscoveryReportStore } from '../../src/always-on/storage/DiscoveryReportStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnReportTool } from '../../src/always-on/tool/AlwaysOnReportTool.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-25T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const saved = (ctx: ReportRunContext) => ctx.report;
async function fixture() {
  const home = await mkdtemp(join(root!, 'ao-report-tool-runtime-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), store = new DiscoveryReportStore(paths);
  const contexts = new AlwaysOnRunContextRegistry();
  const ctx: ReportRunContext = { kind: 'report', sessionKey: 'report-session', runId: 'original-run', projectKey, paths,
    workspace: { runId: 'original-run', projectKey, strategy: 'snapshot-copy', cwd: join(home, 'workspace'), metadata: { startedAt: now.toISOString() } },
    plan: { id: 'original-plan', title: 'Plan', createdAt: now.toISOString(), status: 'executing', summary: 'Summary', rationale: 'Rationale',
      dedupeKey: 'original', sourceRunId: 'parent', planFilePath: 'plans/original-plan.md' }, reportStore: store, reportCallCount: 0 };
  contexts.register(ctx);
  const tool = createAlwaysOnReportTool({ runContexts: contexts, now: () => now });
  const registry = new ToolRegistry(); registry.register(tool);
  const context: PilotDeckToolRuntimeContext = { sessionId: ctx.sessionKey, turnId: 'original-turn', cwd: projectKey,
    permissionMode: 'bypassPermissions', now: () => now,
    permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
  return { home, paths, store, contexts, ctx, tool, registry, context };
}

test('W5 actual AO report ToolRuntime schema and permission selection preserve original parsed native report after retirement', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(); let decisions = 0, writes = 0;
  const caller = { content: '# Caller report\n\n## Notes\nCaller note.' }, selected = { content: '# Selected report\n\n## Notes\nSelected original note.' };
  const runtime = new ToolRuntime(f.registry, { async decide() { decisions++;
    return { type: 'allow', reason: { type: 'runtime', message: 'selected report' }, updatedInput: selected }; } });
  const write = f.store.writeReport.bind(f.store);
  f.store.writeReport = async (id, body) => { writes++; assert.equal(id, f.ctx.runId); entered.resolve(); await release.promise; return write(id, body); };
  const invalid = await runtime.execute({ id: 'invalid', name: f.tool.name, input: { content: 7 } }, f.context);
  assert.equal(invalid.type, 'error'); if (invalid.type === 'error') assert.equal(invalid.error.code, 'invalid_tool_input');
  assert.equal(decisions, 0); assert.equal(writes, 0); assert.equal(f.ctx.reportCallCount, 0);
  const pending = runtime.execute({ id: 'selected-report', name: 'AlwaysOnReport', input: caller }, f.context);
  try {
    await entered.promise; assert.equal(saved(f.ctx), undefined); assert.equal(f.ctx.reportCallCount, 1);
    caller.content = '# Late caller'; selected.content = '# Late selection'; f.contexts.unregister(f.ctx.sessionKey);
    release.resolve(); const result = await pending, report = saved(f.ctx); assert.ok(report);
    assert.equal(result.type, 'success'); assert.equal(result.toolCallId, 'selected-report'); assert.equal(result.toolName, f.tool.name);
    if (result.type !== 'success') assert.fail('Expected successful report');
    assert.deepEqual(result.metadata, { runId: 'original-run', planId: 'original-plan' });
    assert.deepEqual(result.data, { ok: true, reportFilePath: report.filePath, fallbacks: (result.data as { fallbacks: string[] }).fallbacks });
    assert.ok((result.data as { fallbacks: string[] }).fallbacks.includes('section-missing(Verification Results)'));
    const bytes = await readFile(report.filePath), mtime = (await stat(report.filePath)).mtimeMs;
    assert.equal(bytes.toString(), report.markdown); assert.match(report.markdown, /Selected original note/);
    assert.doesNotMatch(report.markdown, /Caller note|Late caller|Late selection/);
    assert.match(report.markdown, /> runId: original-run/); assert.match(report.markdown, /> planId: original-plan/);
    assert.equal(report.finishedAt.toISOString(), now.toISOString());
    const retired = await runtime.execute({ id: 'retired-report', name: f.tool.name, input: { content: '# Retired' } }, f.context);
    assert.equal(retired.type, 'error'); assert.equal(retired.toolCallId, 'retired-report');
    if (retired.type === 'error') { assert.equal(retired.error.code, 'tool_execution_failed'); assert.match(retired.error.message, /outside of an Always-On report or execution turn/); }
    assert.ok((await readFile(report.filePath)).equals(bytes)); assert.equal((await stat(report.filePath)).mtimeMs, mtime);
    assert.equal(writes, 1); assert.equal(decisions, 2); assert.equal(f.ctx.reportCallCount, 1);
  } finally { release.resolve(); await pending; f.contexts.unregister(f.ctx.sessionKey); f.registry.dispose(); }
});

test('W5 actual AO report ToolRuntime wraps Error and undefined prewrite refusal and explicit retry preserves commit ownership', async () => {
  const f = await fixture(); let writes = 0;
  const runtime = new ToolRuntime(f.registry, { async decide() { return { type: 'allow', reason: { type: 'runtime', message: 'controlled' } }; } });
  const execute = (id: string, note: string) => runtime.execute({ id, name: f.tool.name, input: { content: '# Report\n\n## Notes\n' + note } }, f.context);
  const write = f.store.writeReport.bind(f.store);
  try {
    const first = await execute('first', 'Original committed note.'); assert.equal(first.type, 'success');
    const committed = saved(f.ctx); assert.ok(committed);
    const bytes = await readFile(committed.filePath), mtime = (await stat(committed.filePath)).mtimeMs;
    for (const [id, reason] of [['error', new Error('original report refusal')], ['undefined', undefined]] as const) {
      f.store.writeReport = async () => { writes++; throw reason; };
      const result = await execute(id, 'Refused replacement.');
      assert.equal(result.type, 'error'); assert.equal(result.toolCallId, id); assert.equal(result.toolName, f.tool.name);
      if (result.type === 'error') {
        assert.equal(result.error.code, 'tool_execution_failed');
        assert.equal(result.error.message, reason instanceof Error ? reason.message : 'Tool execution failed with a non-Error value.');
        assert.equal(result.error.cause, undefined);
      }
      assert.equal(saved(f.ctx), committed); assert.ok((await readFile(committed.filePath)).equals(bytes));
      assert.equal((await stat(committed.filePath)).mtimeMs, mtime);
    }
    assert.equal(writes, 2); assert.equal(f.ctx.reportCallCount, 3);
    f.store.writeReport = write; const retry = await execute('retry', 'Explicit recovered note.');
    assert.equal(retry.type, 'success'); assert.equal(retry.toolCallId, 'retry');
    const recovered = saved(f.ctx); assert.ok(recovered); assert.notEqual(recovered, committed);
    assert.equal(recovered.filePath, committed.filePath); assert.equal(f.ctx.reportCallCount, 4);
    assert.equal(await readFile(recovered.filePath, 'utf8'), recovered.markdown); assert.match(recovered.markdown, /Explicit recovered note/);
    assert.equal(writes, 2);
  } finally { f.contexts.unregister(f.ctx.sessionKey); f.registry.dispose(); }
});
