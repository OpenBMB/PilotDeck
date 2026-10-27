import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
for (const boundary of ['dispatch', 'receipt'] as const) {
  test(`W5 4600 admitted native AO abort retains original session identity at ${boundary}`, async () => {
    const home = await mkdtemp(join(root!, 'ao-abort-input-')), projectKey = join(home, 'project'), now = new Date('2026-10-24T00:00:00Z');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original abort identity');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    const executing = deferred(), finish = deferred(), abortEntered = deferred(), abortRelease = deferred();
    const requests: string[] = [], aborts: { sessionKey: string; runId?: string; reason?: string }[] = [], closes: string[] = [];
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
      now: () => now, uuid: () => 'parent', alwaysOnStorageProvider: { create: () => storage }, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn(input) {
      requests.push(input.runId!); if (input.runId === 'parent.execute') { executing.resolve(); await finish.promise; }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; },
      async closeSession(input) { closes.push(input.sessionKey); } });
    const running = runtime.rerunPlan({ projectKey, planId: 'plan' });
    let aborting: ReturnType<typeof runtime.abortRun> | undefined;
    const sessionKey = DiscoveryFire.deriveExecutionSessionKey(projectKey, 'parent'), foreign = 'unregistered-session';
    let observed: { aborted: boolean; sessionKey: string; runId?: string } | undefined;
    try {
      await executing.promise;
      assert.equal(runtime.getRunContexts().getExecution(sessionKey)?.runId, 'parent');
      assert.equal(runtime.getRunContexts().get(foreign), undefined);
      const input = { projectKey, sessionKey, reason: 'original reason' };
      aborting = runtime.abortRun(input);
      if (boundary === 'receipt') await abortEntered.promise;
      input.sessionKey = foreign; input.reason = 'late reason';
      await abortEntered.promise; abortRelease.resolve(); observed = await aborting;
      finish.resolve(); assert.equal((await running).error, undefined);
      assert.deepEqual(requests, ['parent.execute', 'parent.report']); assert.equal(aborts.length, 1);
      assert.deepEqual(runtime.getRunContexts().list(), []); assert.equal(closes.length, 2);
      assert.equal((await storage.planStore.getRecord('plan'))?.status, 'completed_no_report');
      console.log(JSON.stringify({ boundary, admittedSession: sessionKey, aborts, receipt: observed, foreignRegistered: false, nativeRunCompleted: true }));
    } finally { finish.resolve(); abortRelease.resolve(); await Promise.allSettled([running, ...(aborting ? [aborting] : [])]); await runtime.stop(); }
    assert.deepEqual({ aborts, receipt: observed }, { aborts: [{ sessionKey, runId: 'parent.execute', reason: 'original reason' }],
      receipt: { aborted: true, sessionKey, runId: 'parent' } }, 'One admitted abort must keep validated target and receipt identity across asynchronous boundaries');
  });
}
