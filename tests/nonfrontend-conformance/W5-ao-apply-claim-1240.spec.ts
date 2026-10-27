import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

async function fixture() {
  const home = await mkdtemp(join(root!, 'ao-apply-claim-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await writeFile(join(projectKey, 'original.txt'), 'before\n'); await writeFile(join(workspace, 'original.txt'), 'after\n');
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  const overrides = new SessionConfigOverrides(); const submitted: string[] = [], closes: string[] = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'claim-parent', alwaysOnStorageProvider: { create: () => storage },
    sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submitted.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No active abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  return { projectKey, storage, runtime, overrides, submitted, closes };
}

test('W5 1240 Always-On apply claim refusal drains original Error or undefined before releasing lock without effect', async () => {
  for (const original of [new Error('original apply claim refusal'), undefined]) {
    const f = await fixture(); const update = f.storage.cycleStore.updateStatus.bind(f.storage.cycleStore);
    const baseline = await readFile(f.storage.paths.cycleIndexFile, 'utf8'); const entered = deferred(), release = deferred();
    f.storage.cycleStore.updateStatus = async () => { entered.resolve(); await release.promise; throw original; };
    const pending = f.runtime.applyCycle({ projectKey: f.projectKey, workCycleId: 'cycle', projectName: 'Original' });
    const observed = pending.then(value => ({ value }), error => ({ error }));
    try {
      await entered.promise; assert.equal(JSON.parse(await readFile(f.storage.paths.discoveryLockFile, 'utf8')).runId, 'claim-parent');
      let stopped = false; const stopping = f.runtime.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false); assert.deepEqual(f.submitted, []);
      assert.equal(f.overrides.get(DiscoveryFire.deriveApplySessionKey(f.projectKey, 'claim-parent')), undefined);
      release.resolve(); const result = await observed; assert.ok('error' in result); assert.equal(result.error, original); await stopping;
      assert.equal(existsSync(f.storage.paths.discoveryLockFile), false); assert.deepEqual(f.closes, []);
      assert.equal(await readFile(f.storage.paths.cycleIndexFile, 'utf8'), baseline);
      assert.equal(await readFile(join(f.projectKey, 'original.txt'), 'utf8'), 'before\n');
    } finally { release.resolve(); await observed; f.storage.cycleStore.updateStatus = update; await f.runtime.stop(); }
  }
});

test('W5 1240 Always-On apply refuses Gateway effect when native cycle disappears before original uncertainty claim', async t => {
  const f = await fixture(); const update = f.storage.cycleStore.updateStatus.bind(f.storage.cycleStore); let claims = 0;
  const nativeCycles = new WorkCycleStore(f.storage.paths);
  f.storage.cycleStore.updateStatus = async (...args) => {
    if (++claims === 1) {
      const index = await nativeCycles.readIndex();
      await nativeCycles.writeIndex({ ...index, cycles: index.cycles.filter(row => row.id !== 'cycle') });
    }
    return update(...args);
  };
  try {
    const result = await f.runtime.applyCycle({ projectKey: f.projectKey, workCycleId: 'cycle', projectName: 'Original' });
    assert.equal(await f.storage.cycleStore.getRecord('cycle'), undefined);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    assert.equal(f.overrides.get(DiscoveryFire.deriveApplySessionKey(f.projectKey, 'claim-parent')), undefined);
    t.diagnostic(JSON.stringify({ claims, submitted: f.submitted, result, closes: f.closes }));
    assert.deepEqual(f.submitted, [], 'No original apply effect may dispatch without a persisted uncertainty claim');
    assert.ok(result.error); assert.equal(await readFile(join(f.projectKey, 'original.txt'), 'utf8'), 'before\n');
  } finally { f.storage.cycleStore.updateStatus = update; await f.runtime.stop(); }
});
