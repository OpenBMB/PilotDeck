import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { DiscoveryFire, acquireDiscoveryLock, releaseDiscoveryLock } from '../../src/always-on/runtime/DiscoveryFire.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

async function check(stage: 'cycle' | 'plans') {
  for (const original of [new Error('original apply ' + stage + ' prelude refusal'), undefined]) {
    const home = await mkdtemp(join(root!, 'ao-apply-' + stage + '-')); const projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
      summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
    const files = [storage.paths.cycleIndexFile, storage.paths.planIndexFile];
    const baseline = await Promise.all(files.map(file => readFile(file, 'utf8')));
    const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
    const entered = deferred(), release = deferred(); let reads = 0, submits = 0, closes = 0;
    const get = storage.cycleStore.getRecord.bind(storage.cycleStore), plans = storage.planStore.readIndex.bind(storage.planStore);
    if (stage === 'cycle') storage.cycleStore.getRecord = async () => { reads++; entered.resolve(); await release.promise; throw original; };
    else storage.planStore.readIndex = async () => { reads++; entered.resolve(); await release.promise; throw original; };
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
      now: () => now, uuid: () => 'prelude-parent', alwaysOnStorageProvider: { create: () => storage }, runContexts: contexts,
      sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { submits++; assert.fail('No prelude dispatch'); },
      async abortTurn() { assert.fail('No active effect'); }, async closeSession() { closes++; } });
    const pending = runtime.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' });
    const observed = pending.then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise; let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      assert.equal((await runtime.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Late' })).error?.code, 'not_ready');
      assert.equal(reads, 1); assert.deepEqual(contexts.list(), []);
      assert.equal(overrides.get(DiscoveryFire.deriveApplySessionKey(projectKey, 'prelude-parent')), undefined);
      assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      release.resolve(); const result = await observed; assert.ok('error' in result); assert.equal(result.error, original);
      await stopping; assert.equal(stopped, true); assert.equal(submits, 0); assert.equal(closes, 0);
      assert.deepEqual(await Promise.all(files.map(file => readFile(file, 'utf8'))), baseline);
      assert.equal(existsSync(storage.paths.runHistoryFile), false); assert.deepEqual(contexts.list(), []);
    } finally { release.resolve(); await observed; storage.cycleStore.getRecord = get; storage.planStore.readIndex = plans; await runtime.stop(); }
  }
}

test('W5 1230 Always-On public apply cycle-read refusal is drained with exact Error or undefined and no effect', async () => { await check('cycle'); });
test('W5 1230 Always-On public apply plan-index refusal is drained with exact Error or undefined and unchanged native records', async () => { await check('plans'); });

test('W5 1230 Always-On apply locked second read refusal releases original lock and permits later ownership', async () => {
  for (const original of [new Error('original locked cycle refusal'), undefined]) {
    const home = await mkdtemp(join(root!, 'ao-apply-locked-read-')); const projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    const baseline = await readFile(storage.paths.cycleIndexFile, 'utf8');
    const get = storage.cycleStore.getRecord.bind(storage.cycleStore); const entered = deferred(), release = deferred(); let reads = 0;
    storage.cycleStore.getRecord = async id => {
      reads++; if (reads === 2) { entered.resolve(); await release.promise; throw original; } return get(id);
    };
    const overrides = new SessionConfigOverrides(); let submits = 0, closes = 0;
    const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, now: () => now,
      uuid: () => 'locked-parent', alwaysOnStorageProvider: { create: () => storage }, sessionOverrides: overrides,
      skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { submits++; assert.fail('No dispatch before locked read'); },
      async abortTurn() { assert.fail('No active run'); }, async closeSession() { closes++; } });
    const pending = runtime.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' });
    const observed = pending.then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise;
      assert.equal(JSON.parse(await readFile(storage.paths.discoveryLockFile, 'utf8')).runId, 'locked-parent');
      assert.equal(await acquireDiscoveryLock(storage.paths, { pid: process.pid, startedAt: now.toISOString(), runId: 'blocked' }), false);
      let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      release.resolve(); const result = await observed; assert.ok('error' in result); assert.equal(result.error, original); await stopping;
      assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal(submits, 0); assert.equal(closes, 0);
      assert.equal(overrides.get(DiscoveryFire.deriveApplySessionKey(projectKey, 'locked-parent')), undefined);
      assert.equal(await readFile(storage.paths.cycleIndexFile, 'utf8'), baseline);
      assert.equal(await acquireDiscoveryLock(storage.paths, { pid: process.pid, startedAt: now.toISOString(), runId: 'later-owner' }), true);
      assert.equal(JSON.parse(await readFile(storage.paths.discoveryLockFile, 'utf8')).runId, 'later-owner');
      await releaseDiscoveryLock(storage.paths); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    } finally { release.resolve(); await observed; storage.cycleStore.getRecord = get; await runtime.stop(); }
  }
});
