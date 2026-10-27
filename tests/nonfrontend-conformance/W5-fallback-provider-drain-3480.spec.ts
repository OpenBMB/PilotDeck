import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));
async function fixture() {
  const home = await mkdtemp(join(root!, 'fallback-provider-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
  return { home, projectKey, storage, overrides: new SessionConfigOverrides(), input: { projectKey, workCycleId: 'cycle', projectName: 'Original' } };
}

test('W5 3480 fallback stop seals synchronously and joins admitted submit original close and unlock', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(), closeEntered = deferred(), closeRelease = deferred();
  let creates = 0, sessionKey = '', closed = 0, stopped = false;
  const control = createStandaloneAlwaysOnControl({ pilotHome: f.home, sessionOverrides: f.overrides,
    alwaysOnStorageProvider: { create() { creates++; return f.storage; } }, agentGateway: {
      async *submitTurn(input) { sessionKey = input.sessionKey; entered.resolve(); await release.promise;
        yield { type: 'error', code: 'result_unknown', recoverable: false, message: 'original unknown' }; },
      async abortTurn() { assert.fail('stop does not invent abort'); },
      async closeSession() { closed++; closeEntered.resolve(); await closeRelease.promise; },
    } });
  const applying = control.applyCycle(f.input); const rawStop = control.stop(); assert.equal(rawStop, control.stop());
  const stopping = rawStop.then(() => { stopped = true; });
  try {
    await entered.promise; await tick(); assert.equal(stopped, false); assert.equal(creates, 1);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), true); assert.ok(f.overrides.get(sessionKey));
    await assert.rejects(control.applyCycle(f.input), /draining or stopped/); assert.equal(creates, 1);
    release.resolve(); await closeEntered.promise; await tick(); assert.equal(stopped, false);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), true); assert.equal(f.overrides.get(sessionKey), undefined);
    closeRelease.resolve(); const result = await applying; await stopping;
    assert.equal(result.error?.code, 'result_unknown'); assert.equal(closed, 1); assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    assert.equal((await f.storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
    assert.equal((await control.abortRun({ projectKey: f.projectKey, sessionKey })).error?.code, 'not_configured');
  } finally { release.resolve(); closeRelease.resolve(); await Promise.allSettled([applying, stopping]); }
});

test('W5 3480 fallback stop and apply retain original selected event appends until persisted', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(), native = new AlwaysOnEventStore(f.storage.paths);
  const writes: Promise<void>[] = [];
  f.storage.eventStore = { appendEvent(event) { entered.resolve(); const pending = release.promise.then(() => native.appendEvent(event)); writes.push(pending); return pending; } };
  const control = createStandaloneAlwaysOnControl({ pilotHome: f.home, sessionOverrides: f.overrides,
    alwaysOnStorageProvider: { create: () => f.storage }, agentGateway: {
      async *submitTurn() { yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
      async abortTurn() {}, async closeSession() {},
    } });
  let applied = false, stopped = false;
  const applying = control.applyCycle(f.input).then(result => { applied = true; return result; });
  await entered.promise; const stopping = control.stop().then(() => { stopped = true; });
  try {
    await tick(); assert.equal(applied, false); assert.equal(stopped, false); assert.deepEqual(await native.readEvents(), []);
    release.resolve(); assert.equal((await applying).error, undefined); await stopping;
    assert.deepEqual((await native.readEvents()).map(e => e.phase).sort(), ['apply_completed', 'apply_started']);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false); assert.equal(writes.length, 2);
  } finally { release.resolve(); await Promise.allSettled([applying, stopping, ...writes]); }
});

test('W5 3480 fallback stop aggregates original admitted acquisition rejection and preserves cached refusal', async () => {
  const f = await fixture(), original = new Error('original acquisition refused'); let creates = 0;
  const control = createStandaloneAlwaysOnControl({ pilotHome: f.home, sessionOverrides: f.overrides,
    alwaysOnStorageProvider: { create() { creates++; throw original; } }, agentGateway: {
      async *submitTurn() { assert.fail('No dispatch'); }, async abortTurn() {}, async closeSession() {},
    } });
  const applying = control.applyCycle(f.input), stopping = control.stop();
  await assert.rejects(applying, e => e === original);
  await assert.rejects(stopping, e => e instanceof AggregateError && e.errors.length === 1 && e.errors[0] === original);
  assert.equal(stopping, control.stop()); await assert.rejects(control.applyCycle(f.input), /draining or stopped/); assert.equal(creates, 1);
});
