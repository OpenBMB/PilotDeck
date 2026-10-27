import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const now = new Date('2026-10-25T00:00:00Z');

for (const mode of ['error', 'undefined'] as const) {
  test('W5 AO public Manager seals both live projects and drains independent terminal refusal and close: ' + mode, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-manager-multiproject-'));
    const projects = ['first', 'second'].map(name => join(home, name));
    const native = createNativeAlwaysOnProjectStorageProvider();
    const stores = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
    const overrides = new SessionConfigOverrides();
    for (let index = 0; index < projects.length; index++) {
      await mkdir(projects[index]);
      const store = stores[index], workspace = join(store.paths.snapshotsDir, 'original');
      await mkdir(workspace, { recursive: true });
      await store.cycleStore.create({ runId: 'seed', projectKey: projects[index], strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
      await store.stateStore.setActiveWorkCycleId('cycle', now);
      const planFilePath = await store.planStore.writePlanMarkdown('plan', '# Original project plan');
      await store.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
        summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    }
    const refusal = mode === 'error' ? new Error('original first-project terminal refusal') : undefined;
    const stateEntered = deferred(), stateRelease = deferred(), closeEntered = deferred(), closeRelease = deferred();
    const complete = stores[0].stateStore.markFireCompleted.bind(stores[0].stateStore);
    stores[0].stateStore.markFireCompleted = async () => { stateEntered.resolve(); await stateRelease.promise; throw refusal; };
    const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 60;
    config.projects = Object.fromEntries(projects.map(project => [project, { enabled: true }]));
    let creates = 0;
    const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'same-parent', sessionOverrides: overrides,
      alwaysOnStorageProvider: { create(input) { creates++; const index = projects.indexOf(input.projectKey); assert.ok(index >= 0); return stores[index]; } },
      logger: { info() {}, warn() {} } });
    const submits: string[] = [], closes: string[] = [];
    const gateway = { async *submitTurn(input: { sessionKey: string; runId?: string }) {
      submits.push(input.sessionKey); assert.ok(overrides.get(input.sessionKey));
      yield { type: 'turn_completed' as const, usage: {}, resultType: 'success' as const, finishReason: 'completed' as const };
    }, async abortTurn() { assert.fail('No active turn remains at terminal gates'); },
    async closeSession(input: { sessionKey: string }) {
      closes.push(input.sessionKey); assert.equal(overrides.get(input.sessionKey), undefined);
      if (input.sessionKey.startsWith('always-on/report:project=' + projects[1] + ':')) {
        closeEntered.resolve(); await closeRelease.promise;
      }
    } };
    manager.bindAgentGateway(gateway); await manager.start();
    const operations = projects.map(projectKey => manager.rerunPlan({ projectKey, planId: 'plan' })
      .then(value => ({ status: 'fulfilled' as const, value }), reason => ({ status: 'rejected' as const, reason })));
    let stopping: Promise<void> | undefined, stopped = false;
    try {
      await Promise.all([stateEntered.promise, closeEntered.promise]);
      assert.equal(creates, 2); assert.equal(submits.length, 4); assert.equal(new Set(submits).size, 4);
      assert.equal(closes.length, 4); assert.ok(submits.every(key => overrides.get(key) === undefined));
      assert.equal((await new DiscoveryPlanStore(stores[0].paths).getRecord('plan'))?.status, 'completed_no_report');
      assert.equal((await new DiscoveryPlanStore(stores[1].paths).getRecord('plan'))?.status, 'executing');
      const firstBytes = await readFile(stores[0].paths.stateFile);
      assert.ok(existsSync(join(stores[0].paths.reportsDir, 'same-parent.md')));
      assert.equal(existsSync(join(stores[1].paths.reportsDir, 'same-parent.md')), false);
      assert.ok(stores.every(store => !existsSync(store.paths.runHistoryFile)));
      stopping = manager.stop(); assert.equal(manager.stop(), stopping);
      void stopping.then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      for (const projectKey of projects) {
        assert.equal((await manager.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'not_ready');
        assert.equal((await manager.applyCycle({ projectKey, projectName: 'Original', workCycleId: 'cycle' })).error?.code, 'not_ready');
        assert.equal((await manager.abortRun({ projectKey, sessionKey: 'unowned' })).error?.code, 'not_ready');
      }
      assert.throws(() => manager.bindAgentGateway(gateway), /draining/);
      await assert.rejects(manager.start(), /draining/);
      stateRelease.resolve(); const first = await operations[0];
      assert.equal(first.status, 'rejected'); if (first.status === 'rejected') assert.equal(first.reason, refusal);
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      assert.ok((await readFile(stores[0].paths.stateFile)).equals(firstBytes));
      closeRelease.resolve(); const second = await operations[1];
      assert.equal(second.status, 'fulfilled'); if (second.status === 'fulfilled') assert.deepEqual(second.value, { runId: 'same-parent', error: undefined });
      await stopping; assert.equal(stopped, true); assert.equal(manager.stop(), stopping);
      assert.equal(submits.length, 4); assert.equal(closes.length, 4); assert.equal(creates, 2);
      assert.equal(existsSync(stores[0].paths.runHistoryFile), false);
      const history = (await readFile(stores[1].paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      assert.equal(history.length, 1); assert.equal(history[0].runId, 'same-parent'); assert.equal(history[0].outcome, 'executed');
      assert.equal(history[0].planId, 'plan'); assert.equal(history[0].workCycleId, 'cycle');
      for (const store of stores) {
        assert.equal((await new DiscoveryPlanStore(store.paths).getRecord('plan'))?.status, 'completed_no_report');
        assert.equal(existsSync(store.paths.discoveryLockFile), false);
      }
      assert.ok((await readFile(stores[0].paths.stateFile)).equals(firstBytes));
      assert.equal((await new DiscoveryStateStore(stores[1].paths).read(now)).lastRunId, 'same-parent');
      assert.ok(submits.every(key => overrides.get(key) === undefined));
      t.diagnostic(JSON.stringify({ mode, projects: 2, sameRunIdDistinctSessions: true, submits: submits.length, closes: closes.length,
        firstCallerRetainsExactRefusal: true, stopWaitsOtherProject: true, managerStop: 'fulfilled', coldHistoryCounts: [0, 1] }));
    } finally {
      stateRelease.resolve(); closeRelease.resolve(); await Promise.allSettled(operations);
      stores[0].stateStore.markFireCompleted = complete; await manager.stop();
    }
  });
}
