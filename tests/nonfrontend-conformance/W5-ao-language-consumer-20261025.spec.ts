import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

const now = new Date('2026-10-25T00:00:00Z');
for (const language of ['en', 'zh-CN'] as const) {
  test(`W5 parsed ${language} reaches public AO Manager native apply prompt and releases original session`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, `ao-language-${language}-`));
    const projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original');
    for (const dir of [projectKey, workspace]) await mkdir(dir, { recursive: true });
    await writeFile(join(projectKey, 'file.txt'), 'before\n');
    await writeFile(join(workspace, 'file.txt'), 'after\n');
    await storage.cycleStore.create({ projectKey, runId: 'seed', strategy: 'snapshot-copy', cwd: workspace,
      metadata: {} }, 'seed', 'cycle-original', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan-original', '# Original Plan');
    await storage.planStore.upsert({ id: 'plan-original', title: 'Original Plan', status: 'ready', createdAt: now.toISOString(),
      summary: 'Local', rationale: 'Local', dedupeKey: 'original', sourceRunId: 'seed', planFilePath });
    await storage.cycleStore.addPlan('cycle-original', 'plan-original');
    const planBefore = await readFile(storage.paths.planIndexFile);
    const diagnostics: PilotConfigDiagnostic[] = [];
    const config = parseAlwaysOnConfig({ language, projects: { [projectKey]: { enabled: true } } }, diagnostics);
    assert.ok(config); assert.deepEqual(diagnostics, []); assert.equal(config.language, language);
    let acquisitions = 0;
    const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'parent-original',
      alwaysOnStorageProvider: { create(input) {
        acquisitions++; assert.equal(input.projectKey, projectKey); assert.equal(input.pilotHome, home); return storage;
      } } });
    const observed: { sessionKey: string; runId: string; message: string; cwd?: string }[] = [];
    const closes: string[] = [];
    manager.bindAgentGateway({ async *submitTurn(input) {
      observed.push({ sessionKey: input.sessionKey, runId: input.runId, message: input.message,
        cwd: manager.getSessionOverrides().get(input.sessionKey)?.cwd });
      yield { type: 'error', code: 'result_unknown', recoverable: false, message: 'Controlled unknown; no business effect' };
    }, async abortTurn() { assert.fail('No active external turn'); }, async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      const result = await manager.applyCycle({ projectKey, projectName: 'Original Project', workCycleId: 'cycle-original' });
      assert.equal(result.error?.code, 'result_unknown');
      await manager.stop();
      const sessionKey = DiscoveryFire.deriveApplySessionKey(projectKey, 'parent-original');
      assert.equal(acquisitions, 1); assert.equal(observed.length, 1);
      assert.deepEqual({ sessionKey: observed[0].sessionKey, runId: observed[0].runId, cwd: observed[0].cwd },
        { sessionKey, runId: 'parent-original.apply', cwd: projectKey });
      const en = 'Always-On apply for project "Original Project".';
      const zh = 'Always-On \u5e94\u7528\u53d8\u66f4\u5230\u9879\u76ee "Original Project"\u3002';
      assert.ok(observed[0].message.startsWith(language === 'en' ? en : zh));
      assert.ok(!observed[0].message.startsWith(language === 'en' ? zh : en));
      for (const value of ['cycle-original', 'Original Plan', projectKey, workspace, '-before', '+after']) {
        assert.ok(observed[0].message.includes(value), value);
      }
      assert.deepEqual(closes, [sessionKey]); assert.equal(manager.getSessionOverrides().get(sessionKey), undefined);
      assert.equal((await storage.cycleStore.getRecord('cycle-original'))?.status, 'result_unknown');
      assert.ok((await readFile(storage.paths.planIndexFile)).equals(planBefore));
      assert.equal(await readFile(join(projectKey, 'file.txt'), 'utf8'), 'before\n');
      assert.equal(await readFile(join(workspace, 'file.txt'), 'utf8'), 'after\n');
      await assert.rejects(stat(storage.paths.discoveryLockFile), { code: 'ENOENT' });
      t.diagnostic(JSON.stringify({ language, prefix: observed[0].message.split('\n')[0], acquisitions,
        submits: observed.length, closes, cwd: observed[0].cwd, planUnchanged: true, sourceFilesUnchanged: true }));
    } finally { await manager.stop(); }
  });
}
