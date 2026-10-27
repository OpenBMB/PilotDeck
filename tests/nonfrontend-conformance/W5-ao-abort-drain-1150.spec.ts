import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 1150 Always-On stop waits admitted original abort request after execution and report settle', async t => {
  const observations: { refuse: boolean; stopEarly: boolean }[] = [];
  for (const refuse of [false, true]) {
    const home = await mkdtemp(join(root!, 'ao-abort-drain-')); const projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original abort drain');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    const executeEntered = deferred(), executeRelease = deferred(), abortEntered = deferred(), abortRelease = deferred();
    const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
    const aborts: unknown[] = [], closes: string[] = [], requests: string[] = []; const original = new Error('held abort refusal');
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
      now: () => now, uuid: () => 'abort-drain-parent', alwaysOnStorageProvider: { create: () => storage },
      runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn(input) {
      requests.push(input.runId!);
      if (input.runId === 'abort-drain-parent.execute') { executeEntered.resolve(); await executeRelease.promise; }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; if (refuse) throw original; },
    async closeSession(input) { closes.push(input.sessionKey); } });
    const pending = runtime.rerunPlan({ projectKey, planId: 'plan' });
    let aborting: ReturnType<typeof runtime.abortRun> | undefined;
    try {
      await executeEntered.promise;
      const sessionKey = DiscoveryFire.deriveExecutionSessionKey(projectKey, 'abort-drain-parent');
      aborting = runtime.abortRun({ projectKey, sessionKey, reason: 'held original abort' }); await abortEntered.promise;
      let abortSettled = false; void aborting.then(() => { abortSettled = true; });
      let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
      executeRelease.resolve(); assert.equal((await pending).error, undefined);
      await new Promise(resolve => setImmediate(resolve));
      const stopEarly = stopped; assert.equal(abortSettled, false);
      assert.deepEqual(requests, ['abort-drain-parent.execute', 'abort-drain-parent.report']);
      assert.deepEqual(aborts, [{ sessionKey, runId: 'abort-drain-parent.execute', reason: 'held original abort' }]);
      assert.deepEqual(contexts.list(), []); assert.equal(closes.length, 2); assert.ok(closes.every(key => overrides.get(key) === undefined));
      const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      assert.equal(history.length, 1); assert.equal(history[0].outcome, 'executed');
      abortRelease.resolve(); const result = await aborting; await stopping;
      assert.equal(result.aborted, !refuse); assert.equal(result.runId, 'abort-drain-parent');
      if (refuse) { assert.equal(result.error?.code, 'abort_failed'); assert.equal(result.error?.message, original.message); }
      assert.equal((await runtime.abortRun({ projectKey, sessionKey })).error?.code, 'not_ready'); assert.equal(aborts.length, 1);
      observations.push({ refuse, stopEarly });
    } finally { executeRelease.resolve(); abortRelease.resolve(); await Promise.allSettled([pending, ...(aborting ? [aborting] : [])]); await runtime.stop(); }
  }
  t.diagnostic(JSON.stringify(observations));
  assert.deepEqual(observations, [{ refuse: false, stopEarly: false }, { refuse: true, stopEarly: false }],
    'Stop must wait the original admitted Gateway abort request in both settlement modes');
});

test('W5 1330 Always-On stop drains two original same-run abort requests independently after execution settles', async () => {
  const home = await mkdtemp(join(root!, 'ao-two-aborts-')); const projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Two original aborts');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const execution = deferred(), executeRelease = deferred();
  const abortEntered = [deferred(), deferred()], abortRelease = [deferred(), deferred()];
  const aborts: { sessionKey: string; runId?: string; reason?: string }[] = [], closes: string[] = [];
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'two-aborts', alwaysOnStorageProvider: { create: () => storage },
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    if (input.runId === 'two-aborts.execute') { execution.resolve(); await executeRelease.promise; }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn(input) {
    const index = aborts.length; aborts.push(input); abortEntered[index].resolve();
    await abortRelease[index].promise; if (index === 1) throw undefined;
  }, async closeSession(input) { closes.push(input.sessionKey); } });
  const running = runtime.rerunPlan({ projectKey, planId: 'plan' });
  const pending: ReturnType<typeof runtime.abortRun>[] = [];
  try {
    await execution.promise;
    const sessionKey = DiscoveryFire.deriveExecutionSessionKey(projectKey, 'two-aborts');
    pending.push(runtime.abortRun({ projectKey, sessionKey, reason: 'first' }));
    pending.push(runtime.abortRun({ projectKey, sessionKey, reason: 'second' }));
    await Promise.all(abortEntered.map(gate => gate.promise));
    let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
    executeRelease.resolve(); assert.equal((await running).error, undefined);
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    assert.deepEqual(contexts.list(), []); assert.equal(closes.length, 2);
    assert.ok(closes.every(key => overrides.get(key) === undefined));
    assert.deepEqual(aborts, [{ sessionKey, runId: 'two-aborts.execute', reason: 'first' },
      { sessionKey, runId: 'two-aborts.execute', reason: 'second' }]);
    abortRelease[0].resolve(); assert.equal((await pending[0]).aborted, true);
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    abortRelease[1].resolve(); const refused = await pending[1];
    assert.equal(refused.aborted, false); assert.equal(refused.runId, 'two-aborts');
    assert.deepEqual(refused.error, { code: 'abort_failed', message: 'undefined' });
    await stopping; assert.equal(stopped, true);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].outcome, 'executed');
    assert.equal((await runtime.abortRun({ projectKey, sessionKey })).error?.code, 'not_ready'); assert.equal(aborts.length, 2);
  } finally { executeRelease.resolve(); abortRelease.forEach(gate => gate.resolve()); await Promise.allSettled([running, ...pending]); await runtime.stop(); }
});
