import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type ReportRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { DiscoveryReportStore } from '../../src/always-on/storage/DiscoveryReportStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnReportTool } from '../../src/always-on/tool/AlwaysOnReportTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
for (const [label, reason] of [['Error', new Error('original report partial write refusal')], ['undefined', undefined]] as const) {
  test(`W5 4370 report native partial ${label} refusal preserves reason but cold file requires explicit recovery`, async () => {
    const home = await mkdtemp(join(root!, 'report-partial-')), projectKey = join(home, 'project');
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), native = new DiscoveryReportStore(paths);
    const registry = new AlwaysOnRunContextRegistry();
    const ctx: ReportRunContext = { kind: 'report', sessionKey: 'session', runId: 'original-run', projectKey, paths,
      workspace: { runId: 'original-run', projectKey, strategy: 'snapshot-copy', cwd: join(home, 'workspace'), metadata: { startedAt: now.toISOString() } },
      plan: { id: 'original-plan', title: 'Plan', createdAt: now.toISOString(), status: 'executing', summary: 'Summary', rationale: 'Rationale',
        dedupeKey: 'original', sourceRunId: 'parent', planFilePath: 'plans/plan.md' }, reportStore: native, reportCallCount: 0 };
    registry.register(ctx);
    const tool = createAlwaysOnReportTool({ runContexts: registry, now: () => now });
    const execute = (content: string) => tool.execute({ content }, { sessionId: 'session' } as never);
    const first = await execute('# Original report\n\n## Notes\nOriginal note.');
    assert.equal(first.data?.ok, true); const committed = ctx.report; assert.ok(committed);
    const original = await readFile(committed.filePath, 'utf8'), nativeWrite = fs.promises.writeFile;
    const prefix = '# Replacement report\n\n> partial'; let writes = 0;
    // Inject a settled partial destination write, then the original syscall refusal.
    fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
      if (String(args[0]) === committed.filePath) { writes++; await nativeWrite(args[0], prefix, 'utf8'); throw reason; }
      return nativeWrite(...args);
    }) as typeof fs.promises.writeFile;
    syncBuiltinESMExports();
    try {
      const outcome = await execute('# Replacement report\n\n## Notes\nReplacement note.').then(
        () => ({ refused: false, reason: null as unknown }), reason => ({ refused: true, reason }));
      assert.equal(outcome.refused, true); assert.equal(outcome.reason, reason); assert.equal(writes, 1);
      assert.equal(ctx.report, committed); assert.equal(ctx.reportCallCount, 2); assert.equal(committed.markdown, original);
      assert.equal(await readFile(committed.filePath, 'utf8'), prefix);
      const partialMtime = (await stat(committed.filePath)).mtimeMs;
      registry.unregister('session');
      await assert.rejects(execute('# Refused after retirement'), /outside of an Always-On report or execution turn/);
      assert.equal(writes, 1); assert.equal(ctx.reportCallCount, 2);
      assert.equal(await readFile(committed.filePath, 'utf8'), prefix); assert.equal((await stat(committed.filePath)).mtimeMs, partialMtime);
      fs.promises.writeFile = nativeWrite;
      syncBuiltinESMExports();
      ctx.reportStore = new DiscoveryReportStore(paths); registry.register(ctx);
      const retry = await execute('# Explicit recovery\n\n## Notes\nRecovered note.');
      assert.equal(retry.data?.ok, true); assert.equal(retry.data?.reportFilePath, committed.filePath);
      assert.equal(ctx.reportCallCount, 3); assert.notEqual(ctx.report, committed);
      const recovered = await readFile(committed.filePath, 'utf8'); assert.equal(recovered, ctx.report!.markdown);
      assert.match(recovered, /Recovered note/); assert.match(recovered, /> runId: original-run/); assert.match(recovered, /> planId: original-plan/);
      assert.doesNotMatch(recovered, /> partial/);
      console.log(JSON.stringify({ label, partialWrites: writes, exactReason: true, inMemoryReport: 'previous-success',
        coldFileAfterRefusal: 'partial-destination', automaticRetry: false, retiredCallWrites: 0, explicitFreshStoreRecovery: true }));
    } finally { fs.promises.writeFile = nativeWrite; syncBuiltinESMExports(); registry.unregister('session'); }
  });
}
