import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type ReportRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { DiscoveryReportStore } from '../../src/always-on/storage/DiscoveryReportStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnReportTool } from '../../src/always-on/tool/AlwaysOnReportTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const report = (ctx: ReportRunContext) => ctx.report;
async function fixture() {
  const home = await mkdtemp(join(root!, 'report-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), native = new DiscoveryReportStore(paths);
  const registry = new AlwaysOnRunContextRegistry();
  const ctx: ReportRunContext = { kind: 'report', sessionKey: 'session', runId: 'original-run', projectKey, paths,
    workspace: { runId: 'original-run', projectKey, strategy: 'snapshot-copy', cwd: join(home, 'workspace'), metadata: { startedAt: now.toISOString() } },
    plan: { id: 'original-plan', title: 'Plan', createdAt: now.toISOString(), status: 'executing', summary: 'Summary', rationale: 'Rationale',
      dedupeKey: 'original', sourceRunId: 'parent', planFilePath: 'plans/plan.md' },
    reportStore: native, reportCallCount: 0 };
  registry.register(ctx);
  const tool = createAlwaysOnReportTool({ runContexts: registry, now: () => now });
  const execute = (content: string) => tool.execute({ content }, { sessionId: 'session' } as never);
  return { paths, native, registry, ctx, tool, execute };
}

test('W5 4150 report storage rejection preserves exact Error or undefined and last committed report', async () => {
  for (const reason of [new Error('original report refusal'), undefined]) {
    const f = await fixture(), entered = deferred(), release = deferred();
    const write = f.native.writeReport.bind(f.native); let writes = 0;
    try {
      const first = await f.execute('# Original report\n\n## Notes\nOriginal note.');
      const committed = report(f.ctx); assert.ok(committed); assert.equal(first.data?.ok, true);
      const before = { bytes: await readFile(committed.filePath), mtime: (await stat(committed.filePath)).mtimeMs };
      f.native.writeReport = async () => { writes++; entered.resolve(); await release.promise; throw reason; };
      const pending = f.execute('# Replacement report\n\n## Notes\nReplacement note.');
      const rejected = assert.rejects(pending, error => Object.is(error, reason));
      try {
        await entered.promise; assert.equal(report(f.ctx), committed); assert.equal(f.ctx.reportCallCount, 2);
        assert.deepEqual({ bytes: await readFile(committed.filePath), mtime: (await stat(committed.filePath)).mtimeMs }, before);
        release.resolve(); await rejected; assert.equal(report(f.ctx), committed); assert.equal(writes, 1);
        assert.deepEqual({ bytes: await readFile(committed.filePath), mtime: (await stat(committed.filePath)).mtimeMs }, before);
      } finally { release.resolve(); await pending.catch(() => undefined); }
      f.native.writeReport = write;
      const retry = await f.execute('# Explicit retry\n\n## Notes\nRetry note.');
      assert.equal(retry.data?.ok, true); assert.equal(f.ctx.reportCallCount, 3);
      assert.match(await readFile(retry.data!.reportFilePath, 'utf8'), /Retry note/);
      assert.notEqual(report(f.ctx), committed);
    } finally { release.resolve(); f.registry.unregister('session'); }
  }
});

test('W5 4150 admitted report retains parsed body after input mutation and registry retirement', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(); let writes = 0;
  const write = f.native.writeReport.bind(f.native);
  f.native.writeReport = async (id, body) => { writes++; assert.equal(id, 'original-run'); entered.resolve(); await release.promise; return write(id, body); };
  const input = { content: '# Original report\n\n## Notes\nOriginal note.' };
  const pending = f.tool.execute(input, { sessionId: 'session' } as never);
  try {
    await entered.promise; assert.equal(report(f.ctx), undefined); assert.equal(f.ctx.reportCallCount, 1);
    input.content = '# Late replacement'; f.registry.unregister('session');
    await assert.rejects(f.execute('# Refused next call'), /outside of an Always-On report or execution turn/);
    assert.equal(writes, 1); assert.equal(f.ctx.reportCallCount, 1);
    release.resolve(); const result = await pending;
    const stored = report(f.ctx); assert.ok(stored); assert.equal(result.data?.reportFilePath, stored.filePath);
    assert.equal(stored.finishedAt.toISOString(), now.toISOString());
    const bytes = await readFile(stored.filePath, 'utf8'); assert.equal(bytes, stored.markdown);
    assert.match(bytes, /Original note/); assert.doesNotMatch(bytes, /Late replacement/);
    assert.match(bytes, /> runId: original-run/); assert.match(bytes, /> planId: original-plan/);
    assert.ok(result.data!.fallbacks.includes('section-missing(Verification Results)'));
    assert.deepEqual(f.registry.list(), []); assert.equal(writes, 1);
  } finally { release.resolve(); await pending; f.registry.unregister('session'); }
});

test('W5 4150 execution context without report store refuses before report persistence', async () => {
  const f = await fixture(); let writes = 0;
  f.native.writeReport = async () => { writes++; assert.fail('No report storage admission'); };
  f.registry.unregister('session');
  f.registry.register({ kind: 'execution', sessionKey: 'session', runId: f.ctx.runId, projectKey: f.ctx.projectKey,
    paths: f.paths, workspace: f.ctx.workspace, plan: f.ctx.plan });
  try {
    await assert.rejects(f.execute('# Refused report'), /context without a reportStore/);
    assert.equal(writes, 0); assert.equal(f.ctx.reportCallCount, 0); assert.equal(report(f.ctx), undefined);
  } finally { f.registry.unregister('session'); }
});
