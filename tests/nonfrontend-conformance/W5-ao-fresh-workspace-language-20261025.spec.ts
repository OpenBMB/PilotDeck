import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

for (const language of ['en', 'zh-CN'] as const) {
  test(`W5 parsed ${language} reaches public AO rerun fresh native workspace then execution and report`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'fresh-workspace-language-'));
    const projectKey = join(home, 'project'), now = new Date('2026-10-25T00:00:00Z');
    await mkdir(projectKey); const source = join(projectKey, 'source.txt'); await writeFile(source, 'Original source\n');
    const original = { bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs };
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const planFilePath = await storage.planStore.writePlanMarkdown('original-plan', '# Original plan\nOriginal steps');
    await storage.planStore.upsert({ id: 'original-plan', title: 'Original plan', status: 'ready', createdAt: now.toISOString(),
      summary: '', rationale: '', dedupeKey: 'original', sourceRunId: 'seed', planFilePath });
    const diagnostics: PilotConfigDiagnostic[] = [];
    const config = parseAlwaysOnConfig({ language, projects: { [projectKey]: { enabled: true } } }, diagnostics);
    assert.ok(config); assert.deepEqual(diagnostics, []);
    let ids = 0, prepared = 0;
    const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => ++ids === 1 ? 'original-parent' : 'fresh-cycle',
      logger: { info() {}, warn() {} }, alwaysOnStorageProvider: { create() { return storage; } } });
    const requests: Array<{ runId: string; sessionKey: string; prefix: string }> = [], closes: string[] = [];
    const workspace = join(storage.paths.snapshotsDir, 'original-parent');
    manager.bindAgentGateway({ async *submitTurn(input) {
      const phase = input.runId.split('.').at(-1);
      assert.ok(phase === 'workspace' || phase === 'execute' || phase === 'report');
      const sessionKey = phase === 'workspace' ? DiscoveryFire.deriveWorkspaceSessionKey(projectKey, 'original-parent')
        : phase === 'execute' ? DiscoveryFire.deriveExecutionSessionKey(projectKey, 'original-parent')
          : DiscoveryFire.deriveReportSessionKey(projectKey, 'original-parent');
      assert.equal(input.sessionKey, sessionKey);
      assert.equal(manager.getSessionOverrides().get(sessionKey)?.cwd, phase === 'workspace' ? projectKey : workspace);
      const prefix = input.message.split('\n')[0];
      assert.equal(/[^\x00-\x7F]/.test(prefix), language === 'zh-CN');
      requests.push({ runId: input.runId, sessionKey, prefix });
      if (phase === 'workspace') {
        assert.equal(prefix, language === 'en' ? 'You are preparing an isolated workspace for an Always-On plan execution.'
          : '\u4f60\u6b63\u5728\u4e3a Always-On \u8ba1\u5212\u6267\u884c\u51c6\u5907\u4e00\u4e2a\u9694\u79bb\u5de5\u4f5c\u533a\u3002');
        assert.ok(input.message.includes(projectKey)); assert.ok(input.message.includes('Original plan'));
        const tool = manager.getTools().find(tool => tool.name === 'always_on_prepare_workspace'); assert.ok(tool);
        const result = await tool.execute({ strategy: 'snapshot-copy' }, { sessionId: sessionKey } as never);
        assert.deepEqual(result.data, { ok: true, strategy: 'snapshot-copy', cwd: workspace, reused: false }); prepared++;
      } else {
        assert.ok(input.message.includes(workspace)); assert.ok(input.message.includes('Original steps'));
        assert.equal(await readFile(join(workspace, 'source.txt'), 'utf8'), 'Original source\n');
        if (phase === 'report') {
          const tool = manager.getTools().find(tool => tool.name === 'always_on_report'); assert.ok(tool);
          const result = await tool.execute({ content: '# Original report\n\n## Notes\nFresh workspace retained.' }, { sessionId: sessionKey } as never);
          assert.equal((result.data as { ok: boolean }).ok, true);
        }
      }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      const result = await manager.rerunPlan({ projectKey, planId: 'original-plan' });
      assert.equal(result.error, undefined); assert.equal(result.runId, 'original-parent'); await manager.stop();
      assert.equal(prepared, 1); assert.deepEqual(requests.map(input => input.runId),
        ['original-parent.workspace', 'original-parent.execute', 'original-parent.report']);
      assert.deepEqual(closes, requests.map(input => input.sessionKey));
      for (const sessionKey of closes) assert.equal(manager.getSessionOverrides().get(sessionKey), undefined);
      const cycle = await storage.cycleStore.getRecord('fresh-cycle'); assert.ok(cycle);
      assert.equal(cycle.workspace.cwd, workspace); assert.equal(cycle.workspace.strategy, 'snapshot-copy');
      assert.deepEqual(cycle.planIds, ['original-plan']);
      assert.equal((await storage.stateStore.read(now)).activeWorkCycleId, 'fresh-cycle');
      assert.equal((await storage.planStore.getRecord('original-plan'))?.status, 'completed');
      assert.ok((await readFile(join(storage.paths.reportsDir, 'original-parent.md'), 'utf8')).includes('Fresh workspace retained.'));
      assert.deepEqual({ bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs }, original);
      await assert.rejects(stat(storage.paths.discoveryLockFile), { code: 'ENOENT' });
      t.diagnostic(JSON.stringify({ language, requests, prepared, cycleId: cycle.id, workspace,
        nativeCopyStrategy: cycle.workspace.metadata.copyStrategy, originalSourceBytesAndNsMtimePreserved: true,
        workspaceRetainedAfterStop: true, schedulerStarted: false, modelCalls: 0 }));
    } finally { await manager.stop(); }
  });
}
