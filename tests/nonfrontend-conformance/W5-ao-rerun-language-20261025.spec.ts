import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

for (const language of ['en', 'zh-CN'] as const) {
  test(`W5 parsed ${language} reaches public AO Manager native rerun execution and report prompts`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'rerun-language-'));
    const projectKey = join(home, 'project'), now = new Date('2026-10-25T00:00:00Z');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original');
    await mkdir(projectKey, { recursive: true }); await mkdir(workspace, { recursive: true });
    const source = join(projectKey, 'original.txt'); await writeFile(source, 'Original source\n');
    const sourceBefore = { bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs };
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace,
      metadata: {} }, 'seed', 'original-cycle', now);
    await storage.stateStore.setActiveWorkCycleId('original-cycle', now);
    const markdown = '# Original plan\nOriginal execution steps';
    const planFilePath = await storage.planStore.writePlanMarkdown('original-plan', markdown);
    await storage.planStore.upsert({ id: 'original-plan', title: 'Original plan', status: 'ready',
      createdAt: now.toISOString(), summary: '', rationale: '', dedupeKey: 'original', sourceRunId: 'seed', planFilePath });
    const diagnostics: PilotConfigDiagnostic[] = [];
    const config = parseAlwaysOnConfig({ language, projects: { [projectKey]: { enabled: true } } }, diagnostics);
    assert.ok(config); assert.deepEqual(diagnostics, []);
    let acquisitions = 0;
    const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'original-parent',
      logger: { info() {}, warn() {} }, alwaysOnStorageProvider: { create(input) {
        acquisitions++; assert.equal(input.projectKey, projectKey); return storage;
      } } });
    const submitted: Array<{ sessionKey: string; runId: string; prefix: string }> = [], closes: string[] = [];
    manager.bindAgentGateway({ async *submitTurn(input) {
      const execute = input.runId === 'original-parent.execute';
      assert.equal(input.runId, execute ? 'original-parent.execute' : 'original-parent.report');
      const sessionKey = execute ? DiscoveryFire.deriveExecutionSessionKey(projectKey, 'original-parent')
        : DiscoveryFire.deriveReportSessionKey(projectKey, 'original-parent');
      assert.equal(input.sessionKey, sessionKey);
      assert.equal(manager.getSessionOverrides().get(sessionKey)?.cwd, workspace);
      const expected = language === 'en' ? (execute
        ? 'You are executing an Always-On discovery plan inside an isolated workspace.'
        : 'You are writing a work report for a completed Always-On plan execution.') : (execute
        ? '\u4f60\u6b63\u5728\u9694\u79bb\u5de5\u4f5c\u533a\u5185\u6267\u884c\u4e00\u4e2a Always-On \u53d1\u73b0\u8ba1\u5212\u3002'
        : '\u4f60\u6b63\u5728\u4e3a\u5df2\u5b8c\u6210\u7684 Always-On \u8ba1\u5212\u6267\u884c\u64b0\u5199\u5de5\u4f5c\u62a5\u544a\u3002');
      assert.equal(input.message.split('\n')[0], expected);
      assert.ok(input.message.includes(markdown)); assert.ok(input.message.includes(workspace));
      submitted.push({ sessionKey, runId: input.runId, prefix: expected });
      if (!execute) {
        const report = manager.getTools().find(tool => tool.name === 'always_on_report'); assert.ok(report);
        const result = await report.execute({ content: '# Original report\n\n## Notes\nOriginal result.' },
          { sessionId: sessionKey } as never);
        assert.equal((result.data as { ok: boolean }).ok, true);
      }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      const result = await manager.rerunPlan({ projectKey, planId: 'original-plan' });
      assert.equal(result.runId, 'original-parent'); assert.equal(result.error, undefined);
      await manager.stop();
      assert.equal(acquisitions, 1); assert.equal(submitted.length, 2);
      assert.deepEqual(submitted.map(input => input.runId), ['original-parent.execute', 'original-parent.report']);
      assert.deepEqual(closes, submitted.map(input => input.sessionKey));
      for (const sessionKey of closes) assert.equal(manager.getSessionOverrides().get(sessionKey), undefined);
      const cold = await new DiscoveryPlanStore(storage.paths).getRecord('original-plan');
      assert.equal(cold?.status, 'completed'); assert.equal(cold.workCycleId, 'original-cycle');
      const report = await readFile(join(storage.paths.reportsDir, 'original-parent.md'), 'utf8');
      assert.ok(report.includes('Original result.')); assert.ok(report.includes('runId: original-parent'));
      const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      assert.equal(history.length, 1); assert.equal(history[0].runId, 'original-parent');
      assert.equal(history[0].outcome, 'executed'); assert.equal(history[0].workCycleId, 'original-cycle');
      assert.deepEqual({ bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs }, sourceBefore);
      await assert.rejects(stat(storage.paths.discoveryLockFile), { code: 'ENOENT' });
      t.diagnostic(JSON.stringify({ language, acquisitions, submitted, closes, coldStatus: cold.status,
        originalSourceBytesAndNsMtimePreserved: true, reusedWorkspace: true, schedulerStarted: false, modelCalls: 0 }));
    } finally { await manager.stop(); }
  });
}
