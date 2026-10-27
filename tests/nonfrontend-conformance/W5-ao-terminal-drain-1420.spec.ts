import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 1420 Always-On public stop drains final state or history refusal while preserving exact native partial commits', async () => {
  for (const boundary of ['state', 'history'] as const) {
    for (const original of [new Error('original public terminal ' + boundary + ' refusal'), undefined]) {
      const home = await mkdtemp(join(root!, 'ao-terminal-drain-')), projectKey = join(home, 'project');
      const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
      const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
      await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
      await storage.stateStore.setActiveWorkCycleId('cycle', now);
      const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original terminal plan');
      await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
        summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
      const entered = deferred(), release = deferred();
      const complete = storage.stateStore.markFireCompleted.bind(storage.stateStore), history = storage.reportStore.appendHistory.bind(storage.reportStore);
      let historyCalls = 0;
      storage.reportStore.appendHistory = async event => {
        historyCalls++; if (boundary === 'history') { entered.resolve(); await release.promise; throw original; }
        return history(event);
      };
      if (boundary === 'state') storage.stateStore.markFireCompleted = async () => { entered.resolve(); await release.promise; throw original; };
      const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
      const submits: string[] = [], closes: string[] = [];
      const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
        now: () => now, uuid: () => 'public-terminal', alwaysOnStorageProvider: { create: () => storage },
        runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
      runtime.bindAgentGateway({ async *submitTurn(input) {
        submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() { assert.fail('No original active turn at final persistence'); }, async closeSession(input) { closes.push(input.sessionKey); } });
      const input = { projectKey, planId: 'plan' };
      const pending = runtime.rerunPlan(input), observed = pending.then(value => ({ value }), error => ({ error }));
      try {
        await entered.promise;
        const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
        assert.equal(plan?.status, 'completed_no_report'); assert.equal(plan?.workCycleId, 'cycle');
        assert.match(await readFile(join(storage.paths.reportsDir, 'public-terminal.md'), 'utf8'), /runId: public-terminal/);
        assert.deepEqual(contexts.list(), []); assert.equal(closes.length, 2);
        assert.ok(closes.every(key => overrides.get(key) === undefined));
        assert.equal(existsSync(storage.paths.runHistoryFile), false);
        const stateBefore = await readFile(storage.paths.stateFile, 'utf8');
        const native = await new DiscoveryStateStore(storage.paths).read(now);
        assert.equal(native.lastRunId, boundary === 'history' ? 'public-terminal' : undefined);
        let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
        await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
        assert.equal((await runtime.rerunPlan(input)).error?.code, 'not_ready');
        release.resolve(); const result = await observed; assert.ok('error' in result); assert.equal(result.error, original);
        await stopping; assert.equal(stopped, true);
        assert.deepEqual(submits, ['public-terminal.execute', 'public-terminal.report']);
        assert.equal(historyCalls, boundary === 'history' ? 1 : 0);
        assert.equal(await readFile(storage.paths.stateFile, 'utf8'), stateBefore);
        assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('plan'))?.status, 'completed_no_report');
        assert.equal(existsSync(storage.paths.runHistoryFile), false);
      } finally {
        release.resolve(); await observed;
        storage.stateStore.markFireCompleted = complete; storage.reportStore.appendHistory = history; await runtime.stop();
      }
    }
  }
});
