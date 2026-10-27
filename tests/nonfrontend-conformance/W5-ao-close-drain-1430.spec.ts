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

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

for (const phase of ['execute', 'report'] as const) {
  test('W5 1430 Always-On public stop waits held ' + phase + ' close and advisory refusal retains original completed history', async () => {
    for (const mode of ['success', 'error', 'undefined'] as const) {
      const home = await mkdtemp(join(root!, 'ao-close-drain-')), projectKey = join(home, 'project');
      const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
      const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
      await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
      await storage.stateStore.setActiveWorkCycleId('cycle', now);
      const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original close fixture');
      await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
        summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
      const entered = deferred(), release = deferred(); const original = mode === 'error' ? new Error('original close refusal') : undefined;
      const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
      const submits: string[] = [], closes: string[] = []; let heldSession = '';
      const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
        now: () => now, uuid: () => 'close-parent', alwaysOnStorageProvider: { create: () => storage },
        runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
      runtime.bindAgentGateway({ async *submitTurn(input) {
        submits.push(input.runId!);
        assert.equal(contexts.get(input.sessionKey)?.runId, 'close-parent'); assert.ok(overrides.get(input.sessionKey));
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
      }, async abortTurn() { assert.fail('Held close is after turn completion'); }, async closeSession(input) {
        closes.push(input.sessionKey);
        assert.equal(contexts.get(input.sessionKey), undefined); assert.equal(overrides.get(input.sessionKey), undefined);
        if (input.sessionKey.startsWith('always-on/' + phase + ':')) {
          heldSession = input.sessionKey; entered.resolve(); await release.promise;
          if (mode !== 'success') throw original;
        }
      } });
      const input = { projectKey, planId: 'plan' }; let finished = false;
      const pending = runtime.rerunPlan(input).then(value => { finished = true; return value; });
      try {
        await entered.promise; assert.equal(finished, false);
        assert.deepEqual(contexts.list(), []); assert.equal(overrides.get(heldSession), undefined);
        assert.equal((await new DiscoveryPlanStore(storage.paths).getRecord('plan'))?.status, 'executing');
        assert.equal(existsSync(storage.paths.runHistoryFile), false);
        assert.equal(existsSync(join(storage.paths.reportsDir, 'close-parent.md')), false);
        assert.deepEqual(submits, phase === 'execute' ? ['close-parent.execute'] : ['close-parent.execute', 'close-parent.report']);
        let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
        await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
        assert.equal((await runtime.rerunPlan(input)).error?.code, 'not_ready');
        release.resolve(); const result = await pending; await stopping;
        assert.equal(stopped, true); assert.equal(result.error, undefined); assert.equal(result.runId, 'close-parent');
        assert.deepEqual(submits, ['close-parent.execute', 'close-parent.report']);
        assert.equal(closes.length, 2); assert.equal(new Set(closes).size, 2);
        assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
        const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
        assert.equal(plan?.status, 'completed_no_report'); assert.equal(plan?.workCycleId, 'cycle');
        const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
        assert.equal(history.length, 1); assert.equal(history[0].runId, 'close-parent'); assert.equal(history[0].outcome, 'executed');
        assert.equal(history[0].planId, 'plan'); assert.equal(history[0].workCycleId, 'cycle');
      } finally { release.resolve(); await pending; await runtime.stop(); }
    }
  });
}
