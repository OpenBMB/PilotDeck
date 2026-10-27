import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { InProcessGateway } from '../../src/gateway/client/InProcessGateway.js';
import type { SessionRouter } from '../../src/gateway/SessionRouter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 4670 public Gateway and native Manager abort retain admitted identity while stop drains', async () => {
  const home = await mkdtemp(join(root!, 'ao-public-abort-')), projectKey = join(home, 'project');
  const now = new Date('2026-10-24T00:00:00Z'), provider = createNativeAlwaysOnProjectStorageProvider();
  const storage = provider.create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Public abort identity');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'parent',
    alwaysOnStorageProvider: provider, logger: { info() {}, warn() {} } });
  const gateway = new InProcessGateway({} as SessionRouter, { alwaysOnControl: manager });
  const executing = deferred(), finish = deferred(), abortEntered = deferred(), abortRelease = deferred();
  const requests: string[] = [], aborts: { sessionKey: string; runId?: string; reason?: string }[] = [], closes: string[] = [];
  manager.bindAgentGateway({ async *submitTurn(input) {
    requests.push(input.runId!); if (input.runId === 'parent.execute') { executing.resolve(); await finish.promise; }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; },
    async closeSession(input) { closes.push(input.sessionKey); } });
  const running = gateway.alwaysOnRerunPlan({ projectKey, planId: 'plan' });
  let aborting: ReturnType<typeof gateway.alwaysOnAbort> | undefined, stopping: Promise<void> | undefined;
  const sessionKey = DiscoveryFire.deriveExecutionSessionKey(projectKey, 'parent'), foreign = 'unregistered-session';
  let observed: Awaited<ReturnType<typeof gateway.alwaysOnAbort>> | undefined;
  try {
    await executing.promise;
    const input = { projectKey, sessionKey, reason: 'original reason' };
    aborting = gateway.alwaysOnAbort(input);
    input.sessionKey = foreign; input.reason = 'late reason';
    await abortEntered.promise;
    let stopped = false; stopping = manager.stop().then(() => { stopped = true; });
    await Promise.resolve(); assert.equal(stopped, false);
    const refused = await gateway.alwaysOnAbort({ projectKey, sessionKey, reason: 'after stop' });
    assert.equal(refused.aborted, false); assert.equal(refused.error?.code, 'not_ready');
    assert.equal(aborts.length, 1);
    abortRelease.resolve(); observed = await aborting;
    await Promise.resolve(); assert.equal(stopped, false);
    finish.resolve(); assert.equal((await running).error, undefined); await stopping;
    assert.deepEqual(requests, ['parent.execute', 'parent.report']); assert.equal(aborts.length, 1);
    assert.equal(closes.length, 2);
    const cold = provider.create({ pilotHome: home, projectKey });
    assert.equal((await cold.planStore.getRecord('plan'))?.status, 'completed_no_report');
    await gateway.disposeAsync();
    console.log(JSON.stringify({ admittedSession: sessionKey, aborts, receipt: observed, publicStoppedRefusal: refused,
      managerStopped: stopped, gatewayDisposed: true, coldStatus: 'completed_no_report', requests, closes }));
  } finally {
    finish.resolve(); abortRelease.resolve();
    await Promise.allSettled([running, ...(aborting ? [aborting] : []), ...(stopping ? [stopping] : [])]);
    await manager.stop(); await gateway.disposeAsync();
  }
  assert.deepEqual({ aborts, receipt: observed }, { aborts: [{ sessionKey, runId: 'parent.execute', reason: 'original reason' }],
    receipt: { aborted: true, sessionKey, runId: 'parent' } }, 'Public Gateway admission must keep the validated session/run command identity');
});
