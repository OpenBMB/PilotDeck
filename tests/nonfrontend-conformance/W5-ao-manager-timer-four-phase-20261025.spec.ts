import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 public AO Manager real timer completes fresh four phases and stop drains original report and native terminal commit', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'manager-timer-four-'));
  const projectKey = join(home, 'project'), now = new Date('2026-10-25T00:00:00Z');
  await mkdir(projectKey); const source = join(projectKey, 'original.txt'); await writeFile(source, 'Original source\n');
  const sourceBefore = { bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs };
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const diagnostics: PilotConfigDiagnostic[] = [];
  const config = parseAlwaysOnConfig({ language: 'zh-CN', trigger: { tickIntervalMinutes: 0.001, dailyBudget: 1, cooldownMinutes: 0 },
    projects: { [projectKey]: { enabled: true } } }, diagnostics);
  assert.ok(config); assert.deepEqual(diagnostics, []);
  const content = `# Original timer plan\n> Always-On Discovery Plan\n> id: timer-plan\n> sourceRunId: timer-parent\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: timer-original\n\n## Summary\nLocal native timer.\n\n## Rationale\nVerify original public lifecycle.\n\n## Context Signals\n- Original local source.\n\n## Proposed Change\nWrite a result inside the snapshot.\n\n## Execution Steps\n1. Write local result.\n\n## Verification\n- Read local result.\n`;
  let ids = 0, acquisitions = 0, prepares = 0, reports = 0;
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now,
    uuid: () => ++ids === 1 ? 'timer-parent' : 'timer-cycle', logger: { info() {}, warn() {} },
    alwaysOnStorageProvider: { create(input) { acquisitions++; assert.equal(input.projectKey, projectKey); return storage; } },
    sessionCatalog: { async list() { return []; } } });
  const entered = deferred(), release = deferred(), requests: Array<{ runId: string; sessionKey: string }> = [], closes: string[] = [];
  const workspace = join(storage.paths.snapshotsDir, 'timer-parent');
  manager.bindAgentGateway({ async *submitTurn(input) {
    const phase = input.runId.split('.').at(-1);
    assert.ok(['discovery', 'workspace', 'execute', 'report'].includes(phase!));
    requests.push({ runId: input.runId, sessionKey: input.sessionKey });
    assert.equal(/[^\x00-\x7F]/.test(input.message.split('\n')[0]), true);
    assert.equal(manager.getSessionOverrides().get(input.sessionKey)?.cwd,
      phase === 'discovery' || phase === 'workspace' ? projectKey : workspace);
    assert.equal(existsSync(storage.paths.discoveryLockFile), true);
    if (phase === 'discovery') {
      const tool = manager.getTools().find(tool => tool.name === 'always_on_discovery_plan'); assert.ok(tool);
      const result = await tool.execute({ title: 'Original timer plan', summary: 'Local', rationale: 'Local', dedupeKey: 'timer-original', content },
        { sessionId: input.sessionKey } as never);
      assert.equal((result.data as { planId: string }).planId, 'timer-plan');
    } else if (phase === 'workspace') {
      const tool = manager.getTools().find(tool => tool.name === 'always_on_prepare_workspace'); assert.ok(tool);
      const result = await tool.execute({ strategy: 'snapshot-copy' }, { sessionId: input.sessionKey } as never);
      assert.equal((result.data as { cwd: string }).cwd, workspace); prepares++;
    } else if (phase === 'execute') {
      assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'Original source\n');
      assert.equal((await storage.planStore.getRecord('timer-plan'))?.status, 'executing');
      assert.deepEqual((await storage.cycleStore.getRecord('timer-cycle'))?.planIds, ['timer-plan']);
      await writeFile(join(workspace, 'result.txt'), 'Original snapshot result\n');
    } else {
      assert.equal(await readFile(join(workspace, 'result.txt'), 'utf8'), 'Original snapshot result\n');
      const tool = manager.getTools().find(tool => tool.name === 'always_on_report'); assert.ok(tool);
      const result = await tool.execute({ content: '# Original timer report\n\n## Notes\nOriginal snapshot result.' }, { sessionId: input.sessionKey } as never);
      assert.equal((result.data as { ok: boolean }).ok, true); reports++;
      entered.resolve(); await release.promise;
    }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('Scheduler stop drains the original turn'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await manager.start();
    await Promise.race([entered.promise, new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Original timer did not reach report')), 5000); })]);
    clearTimeout(timeout);
    assert.equal(acquisitions, 1); assert.equal(prepares, 1); assert.equal(reports, 1);
    assert.deepEqual(requests.map(input => input.runId), ['timer-parent.discovery', 'timer-parent.workspace', 'timer-parent.execute', 'timer-parent.report']);
    assert.equal(closes.length, 3); assert.equal(existsSync(storage.paths.runHistoryFile), false);
    assert.equal((await storage.stateStore.read(now)).todayRunCount, 1);
    assert.equal((await storage.stateStore.read(now)).lastFireOutcome, undefined);
    let stopped = false;
    const stopping = manager.stop(); assert.equal(manager.stop(), stopping);
    void stopping.then(() => { stopped = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(stopped, false); assert.equal(existsSync(storage.paths.discoveryLockFile), true);
    assert.ok(manager.getSessionOverrides().get(requests[3].sessionKey));
    assert.equal((await manager.rerunPlan({ projectKey, planId: 'timer-plan' })).error?.code, 'not_ready');
    await assert.rejects(manager.start(), /draining/);
    release.resolve(); await stopping;
    assert.equal(stopped, true); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.deepEqual(closes, requests.map(input => input.sessionKey));
    for (const sessionKey of closes) assert.equal(manager.getSessionOverrides().get(sessionKey), undefined);
    const state = await storage.stateStore.read(now), plan = await storage.planStore.getRecord('timer-plan');
    assert.equal(state.lastRunId, 'timer-parent'); assert.equal(state.lastFireOutcome, 'executed'); assert.equal(state.todayRunCount, 1);
    assert.equal(state.activeWorkCycleId, 'timer-cycle'); assert.equal(plan?.status, 'completed'); assert.equal(plan.workCycleId, 'timer-cycle');
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'timer-parent'); assert.equal(history[0].planId, 'timer-plan');
    assert.equal(history[0].workCycleId, 'timer-cycle'); assert.equal(history[0].outcome, 'executed');
    assert.equal(existsSync(join(projectKey, 'result.txt')), false);
    assert.deepEqual({ bytes: await readFile(source), mtime: (await stat(source, { bigint: true })).mtimeNs }, sourceBefore);
    t.diagnostic(JSON.stringify({ requests, prepares, reports, publicStopWaited: true, history: history.length,
      nativeCopy: (await storage.cycleStore.getRecord('timer-cycle'))?.workspace.metadata.copyStrategy,
      originalSourceBytesAndNsMtimePreserved: true, actualTimer: true, manualTickCalls: 0, modelCalls: 0 }));
  } finally { clearTimeout(timeout); release.resolve(); await manager.stop(); }
});
