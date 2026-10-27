import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

async function fixture(close: () => Promise<void>) {
  const home = await mkdtemp(join(root!, 'ao-apply-settlement-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await writeFile(join(projectKey, 'original.txt'), 'before\n'); await writeFile(join(workspace, 'original.txt'), 'after\n');
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  const overrides = new SessionConfigOverrides(); const submitted: string[] = [], closes: string[] = [];
  const sessionKey = DiscoveryFire.deriveApplySessionKey(projectKey, 'settle-parent');
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'settle-parent', alwaysOnStorageProvider: { create: () => storage },
    sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submitted.push(input.runId!);
    assert.equal((await new WorkCycleStore(storage.paths).getRecord('cycle'))?.status, 'result_unknown');
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort requested'); }, async closeSession(input) { closes.push(input.sessionKey); await close(); } });
  return { home, projectKey, storage, overrides, submitted, closes, sessionKey, runtime,
    input: { projectKey, workCycleId: 'cycle', projectName: 'Original' } };
}

test('W5 1320 Always-On apply final status refusal drains before stop and retains native uncertainty without replay', async () => {
  for (const original of [new Error('original final status refusal'), undefined]) {
    const f = await fixture(async () => {}); const entered = deferred(), release = deferred();
    const update = f.storage.cycleStore.updateStatus.bind(f.storage.cycleStore); let updates = 0;
    f.storage.cycleStore.updateStatus = async (...args) => {
      if (++updates === 2) { entered.resolve(); await release.promise; throw original; }
      return update(...args);
    };
    const pending = f.runtime.applyCycle(f.input);
    const observed = pending.then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise;
      assert.ok(f.overrides.get(f.sessionKey)); assert.deepEqual(f.closes, []);
      assert.equal(JSON.parse(await readFile(f.storage.paths.discoveryLockFile, 'utf8')).runId, 'settle-parent');
      let stopped = false; const stopping = f.runtime.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      assert.equal((await f.runtime.applyCycle(f.input)).error?.code, 'not_ready');
      release.resolve(); const result = await observed; assert.ok('error' in result); assert.equal(result.error, original);
      await stopping; assert.deepEqual(f.submitted, ['settle-parent.apply']); assert.deepEqual(f.closes, [f.sessionKey]);
      assert.equal(f.overrides.get(f.sessionKey), undefined); assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
      assert.equal((await new WorkCycleStore(f.storage.paths).getRecord('cycle'))?.status, 'result_unknown');
      assert.equal((await new AlwaysOnEventStore(f.storage.paths).readEvents()).some(row => row.phase === 'apply_completed'), false);
      const cold = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: f.home, projectKey: f.projectKey, skipToolCreation: true });
      cold.bindAgentGateway({ async *submitTurn() { assert.fail('Uncertain cycle cannot replay'); }, async abortTurn() {}, async closeSession() {} });
      try { assert.equal((await cold.applyCycle(f.input)).error?.code, 'result_unknown'); } finally { await cold.stop(); }
      assert.equal(await readFile(join(f.projectKey, 'original.txt'), 'utf8'), 'before\n');
    } finally { release.resolve(); await observed; f.storage.cycleStore.updateStatus = update; await f.runtime.stop(); }
  }
});

test('W5 1320 Always-On successful apply drains held original close and preserves committed status on close refusal', async () => {
  for (const refuse of [false, true]) {
    const entered = deferred(), release = deferred();
    const f = await fixture(async () => { entered.resolve(); await release.promise; if (refuse) throw new Error('original close refusal'); });
    const pending = f.runtime.applyCycle(f.input); let settled = false; void pending.then(() => { settled = true; });
    try {
      await entered.promise;
      assert.equal(f.overrides.get(f.sessionKey), undefined);
      assert.equal((await new WorkCycleStore(f.storage.paths).getRecord('cycle'))?.status, 'active');
      assert.ok(existsSync(f.storage.paths.discoveryLockFile)); assert.equal(settled, false);
      let stopped = false; const stopping = f.runtime.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
      release.resolve(); const result = await pending; await stopping;
      assert.equal(result.error, undefined); assert.equal(result.sessionKey, f.sessionKey);
      assert.deepEqual(f.submitted, ['settle-parent.apply']); assert.deepEqual(f.closes, [f.sessionKey]);
      assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
      const events = await new AlwaysOnEventStore(f.storage.paths).readEvents();
      assert.equal(events.filter(row => row.phase === 'apply_started').length, 1);
      assert.equal(events.filter(row => row.phase === 'apply_completed').length, 1);
      assert.equal(existsSync(f.storage.paths.runHistoryFile), false);
      assert.equal(await readFile(join(f.projectKey, 'original.txt'), 'utf8'), 'before\n');
    } finally { release.resolve(); await pending; await f.runtime.stop(); }
  }
});

test('W5 1320 Always-On two public runtimes share native apply exclusion before claim and observe restored status after completion', async () => {
  const f = await fixture(async () => {}); const entered = deferred(), release = deferred();
  const get = f.storage.cycleStore.getRecord.bind(f.storage.cycleStore); let reads = 0;
  f.storage.cycleStore.getRecord = async id => {
    if (++reads === 2) { entered.resolve(); await release.promise; }
    return get(id);
  };
  const other = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: f.home, projectKey: f.projectKey,
    now: () => now, uuid: () => 'competing-parent', skipToolCreation: true });
  let competingSubmits = 0, competingCloses = 0;
  other.bindAgentGateway({ async *submitTurn() { competingSubmits++; assert.fail('Competing apply cannot dispatch'); },
    async abortTurn() { assert.fail('No competing effect'); }, async closeSession() { competingCloses++; } });
  const pending = f.runtime.applyCycle(f.input);
  try {
    await entered.promise;
    assert.equal((await new WorkCycleStore(f.storage.paths).getRecord('cycle'))?.status, 'active');
    assert.equal(JSON.parse(await readFile(f.storage.paths.discoveryLockFile, 'utf8')).runId, 'settle-parent');
    const competing = await other.applyCycle(f.input);
    assert.equal(competing.error?.code, 'discovery_busy'); assert.equal(competing.sessionKey, '');
    assert.equal(competingSubmits, 0); assert.equal(competingCloses, 0); assert.deepEqual(f.submitted, []);
    await other.stop();
    assert.equal(JSON.parse(await readFile(f.storage.paths.discoveryLockFile, 'utf8')).runId, 'settle-parent');
    release.resolve(); assert.equal((await pending).error, undefined); await f.runtime.stop();
    assert.deepEqual(f.submitted, ['settle-parent.apply']); assert.deepEqual(f.closes, [f.sessionKey]);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    assert.equal((await new WorkCycleStore(f.storage.paths).getRecord('cycle'))?.status, 'active');
    const events = await new AlwaysOnEventStore(f.storage.paths).readEvents();
    assert.equal(events.filter(row => row.phase === 'apply_started').length, 1);
    assert.equal(events.filter(row => row.phase === 'apply_completed').length, 1);
    assert.equal(await readFile(join(f.projectKey, 'original.txt'), 'utf8'), 'before\n');
  } finally { release.resolve(); await pending; f.storage.cycleStore.getRecord = get; await other.stop(); await f.runtime.stop(); }
});

test('W5 1340 Always-On apply refuses confirmed success when native cycle disappears before final status settlement', async t => {
  const f = await fixture(async () => {});
  const native = new WorkCycleStore(f.storage.paths);
  const update = f.storage.cycleStore.updateStatus.bind(f.storage.cycleStore); let writes = 0;
  f.storage.cycleStore.updateStatus = async (...args) => {
    if (++writes === 2) {
      const index = await native.readIndex();
      await native.writeIndex({ ...index, cycles: index.cycles.filter(row => row.id !== 'cycle') });
    }
    return update(...args);
  };
  try {
    const result = await f.runtime.applyCycle(f.input); await f.runtime.stop();
    assert.equal(await native.getRecord('cycle'), undefined);
    assert.deepEqual(f.submitted, ['settle-parent.apply']); assert.deepEqual(f.closes, [f.sessionKey]);
    assert.equal(f.overrides.get(f.sessionKey), undefined); assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    const events = await new AlwaysOnEventStore(f.storage.paths).readEvents();
    t.diagnostic(JSON.stringify({ result, writes, completedEvents: events.filter(row => row.phase === 'apply_completed').length }));
    assert.ok(result.error, 'Successful Gateway turn cannot certify missing original native final status settlement');
    assert.equal(events.filter(row => row.phase === 'apply_completed').length, 0);
  } finally { f.storage.cycleStore.updateStatus = update; await f.runtime.stop(); }
});
