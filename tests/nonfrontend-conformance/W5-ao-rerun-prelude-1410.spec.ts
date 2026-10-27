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

async function fixture() {
  const home = await mkdtemp(join(root!, 'ao-rerun-prelude-')), projectKey = join(home, 'project');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original ready plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
  const submits: string[] = [], closes: string[] = []; let ids = 0;
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'rerun-prelude-' + ++ids, alwaysOnStorageProvider: { create: () => storage },
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort requested'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  return { home, projectKey, storage, contexts, overrides, submits, closes, runtime, input: { projectKey, planId: 'plan' } };
}

async function refusedRead(stage: 'record' | 'body') {
  for (const original of [new Error('original rerun ' + stage + ' refusal'), undefined]) {
    const f = await fixture(), entered = deferred(), release = deferred();
    const get = f.storage.planStore.getRecord.bind(f.storage.planStore), body = f.storage.planStore.readPlanMarkdown.bind(f.storage.planStore);
    const files = [f.storage.paths.planIndexFile, f.storage.paths.cycleIndexFile, f.storage.paths.stateFile];
    const baseline = await Promise.all(files.map(file => readFile(file, 'utf8'))); let reads = 0;
    if (stage === 'record') f.storage.planStore.getRecord = async () => { reads++; entered.resolve(); await release.promise; throw original; };
    else f.storage.planStore.readPlanMarkdown = async () => { reads++; entered.resolve(); await release.promise; throw original; };
    const pending = f.runtime.rerunPlan(f.input), observed = pending.then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise;
      const duplicate = await f.runtime.rerunPlan(f.input);
      assert.equal(duplicate.error?.code, 'result_unknown'); assert.equal(reads, 1);
      let stopped = false; const stopping = f.runtime.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      release.resolve(); const result = await observed; assert.ok('error' in result); assert.equal(result.error, original); await stopping;
      assert.deepEqual(f.submits, []); assert.deepEqual(f.closes, []); assert.deepEqual(f.contexts.list(), []);
      assert.equal(existsSync(f.storage.paths.eventsFile), false); assert.equal(existsSync(f.storage.paths.runHistoryFile), false);
      assert.deepEqual(await Promise.all(files.map(file => readFile(file, 'utf8'))), baseline);
      f.storage.planStore.getRecord = get; f.storage.planStore.readPlanMarkdown = body;
      const cold = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: f.home, projectKey: f.projectKey,
        now: () => now, uuid: () => 'after-refusal', skipToolCreation: true });
      const retry: string[] = [];
      cold.bindAgentGateway({ async *submitTurn(input) { retry.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
        async abortTurn() {}, async closeSession() {} });
      try { assert.equal((await cold.rerunPlan(f.input)).error, undefined); } finally { await cold.stop(); }
      assert.deepEqual(retry, ['after-refusal.execute', 'after-refusal.report']);
    } finally { release.resolve(); await observed; f.storage.planStore.getRecord = get; f.storage.planStore.readPlanMarkdown = body; await f.runtime.stop(); }
  }
}

test('W5 1410 Always-On rerun original plan-read refusal drains and releases same-plan admission for cold retry', async () => { await refusedRead('record'); });
test('W5 1410 Always-On rerun original markdown-read refusal drains and leaves native state untouched before cold retry', async () => { await refusedRead('body'); });

test('W5 1410 Always-On rerun refuses execution when original native plan disappears before executing claim', async t => {
  const f = await fixture(), native = new DiscoveryPlanStore(f.storage.paths);
  const update = f.storage.planStore.updateStatus.bind(f.storage.planStore); let missingClaims = 0;
  f.storage.planStore.updateStatus = async (...args) => {
    if (args[1].status === 'executing') {
      const index = await native.readIndex(); await native.writeIndex({ ...index, plans: index.plans.filter(row => row.id !== 'plan') });
    }
    const result = await update(...args); if (!result) missingClaims++; return result;
  };
  try {
    const result = await f.runtime.rerunPlan(f.input); await f.runtime.stop();
    assert.equal(await native.getRecord('plan'), undefined); assert.deepEqual(f.contexts.list(), []);
    t.diagnostic(JSON.stringify({ submits: f.submits, result, missingClaims, closes: f.closes }));
    assert.deepEqual(f.submits, [], 'Missing original native executing claim must prevent execution dispatch');
    assert.ok(result.error);
  } finally { f.storage.planStore.updateStatus = update; await f.runtime.stop(); }
});
