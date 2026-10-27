import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2270 cold explicit rerun after terminal partial commit executes anew rather than reconciling missing history', async () => {
  for (const boundary of ['state', 'history'] as const) {
    const home = await mkdtemp(join(root!, 'terminal-retry-')), projectKey = join(home, 'project');
    const provider = createNativeAlwaysOnProjectStorageProvider();
    const storage = provider.create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original retry plan');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    const failure = new Error('original terminal ' + boundary + ' refusal');
    if (boundary === 'state') storage.stateStore.markFireCompleted = async () => { throw failure; };
    else storage.reportStore.appendHistory = async () => { throw failure; };
    const submits: string[] = [], closes: string[] = [];
    const gateway = { async *submitTurn(input: { runId?: string }) {
      submits.push(input.runId!);
      yield { type: 'turn_completed' as const, usage: {}, resultType: 'success' as const, finishReason: 'completed' as const };
    }, async abortTurn() { assert.fail('No cancellation requested'); },
    async closeSession(input: { sessionKey: string }) { closes.push(input.sessionKey); } };
    const config = defaultAlwaysOnConfig();
    const first = createAlwaysOnRuntime({ config, pilotHome: home, projectKey, now: () => now, uuid: () => 'first',
      alwaysOnStorageProvider: { create: () => storage }, skipToolCreation: true, logger: { info() {}, warn() {} } });
    first.bindAgentGateway(gateway);
    try { await assert.rejects(first.rerunPlan({ projectKey, planId: 'plan' }), error => error === failure); }
    finally { await first.stop(); }
    assert.deepEqual(submits, ['first.execute', 'first.report']);
    assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('plan'))?.status, 'completed_no_report');
    assert.equal(existsSync(storage.paths.runHistoryFile), false);
    const firstReport = await readFile(join(storage.paths.reportsDir, 'first.md'));
    const afterFailure = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(afterFailure.lastRunId, boundary === 'history' ? 'first' : undefined);

    const cold = createAlwaysOnRuntime({ config, pilotHome: home, projectKey, now: () => now, uuid: () => 'retry',
      skipToolCreation: true, logger: { info() {}, warn() {} } });
    cold.bindAgentGateway(gateway);
    try {
      const result = await cold.rerunPlan({ projectKey, planId: 'plan' });
      assert.equal(result.runId, 'retry'); assert.equal(result.error, undefined);
      assert.deepEqual(submits, ['first.execute', 'first.report', 'retry.execute', 'retry.report']);
      assert.equal(closes.length, 4); assert.equal(new Set(closes).size, 4);
      assert.ok((await readFile(join(storage.paths.reportsDir, 'first.md'))).equals(firstReport));
      const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      assert.deepEqual(history.map(row => row.runId), ['retry']); assert.equal(history[0].outcome, 'executed');
      const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
      assert.equal(plan?.status, 'completed_no_report'); assert.equal(plan?.workCycleId, 'cycle');
      assert.equal(plan?.reportFilePath, 'reports/retry.md');
      assert.match(await readFile(join(storage.paths.reportsDir, 'retry.md'), 'utf8'), /runId: retry/);
      assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).lastRunId, 'retry');
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    } finally { await cold.stop(); }
  }
});
