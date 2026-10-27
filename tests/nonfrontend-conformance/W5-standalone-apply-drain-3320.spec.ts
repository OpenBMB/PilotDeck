import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import type { AlwaysOnControlPort } from '../../src/always-on/protocol/AlwaysOnControlPort.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));

async function fixture() {
  const home = await mkdtemp(join(root!, 'standalone-apply-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await writeFile(join(projectKey, 'original.txt'), 'before\n'); await writeFile(join(workspace, 'original.txt'), 'after\n');
  const now = new Date();
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('original-plan', '# Original plan');
  await storage.planStore.upsert({ id: 'original-plan', title: 'Original plan', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'original', sourceRunId: 'seed', planFilePath });
  await storage.cycleStore.addPlan('cycle', 'original-plan');
  const plans = await readFile(storage.paths.planIndexFile);
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: home, alwaysOnStorageProvider: { create: () => storage } });
  const overrides = bundle.getInitialGatewayOptions().sessionOverrides;
  return { home, projectKey, storage, plans, bundle, overrides,
    input: { projectKey, workCycleId: 'cycle', projectName: 'Original' } };
}

test('W5 3320 disabled AO bundle stop drains admitted native standalone apply through original close', async t => {
  const f = await fixture();
  const entered = deferred(), release = deferred(), closeEntered = deferred(), closeRelease = deferred();
  let control: AlwaysOnControlPort | undefined, sessionKey = '', parent = '', closed = 0;
  f.bundle.attach({ updateSubsystems(update) { control = update.alwaysOnControl; }, agentGateway: {
    async *submitTurn(input) {
      sessionKey = input.sessionKey; assert.ok(input.runId.endsWith('.apply')); parent = input.runId.slice(0, -6);
      assert.equal(sessionKey, DiscoveryFire.deriveApplySessionKey(f.projectKey, parent));
      assert.equal((await f.storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
      assert.equal(JSON.parse(await readFile(f.storage.paths.discoveryLockFile, 'utf8')).runId, parent);
      assert.equal(f.overrides.get(sessionKey)?.cwd, f.projectKey);
      entered.resolve(); await release.promise;
      yield { type: 'error', code: 'result_unknown', recoverable: false, message: 'Controlled unknown apply' };
    }, async abortTurn() { assert.fail('No abort requested'); },
    async closeSession(input) { assert.equal(input.sessionKey, sessionKey); closed++; closeEntered.resolve(); await closeRelease.promise; },
  } });
  let applying: ReturnType<AlwaysOnControlPort['applyCycle']> | undefined, stopping: Promise<void> | undefined;
  let stopped = false, settled = false;
  try {
    assert.deepEqual(await f.bundle.start(), { alwaysOn: false, cron: false }); assert.ok(control);
    applying = control.applyCycle(f.input); void applying.then(() => { settled = true; }); await entered.promise;
    stopping = f.bundle.stop().then(() => { stopped = true; }); await tick();
    const duringSubmit = { stopped, settled, published: !!control, lock: existsSync(f.storage.paths.discoveryLockFile), override: !!f.overrides.get(sessionKey) };
    release.resolve(); await closeEntered.promise; await tick();
    const duringClose = { stopped, settled, lock: existsSync(f.storage.paths.discoveryLockFile), override: !!f.overrides.get(sessionKey) };
    closeRelease.resolve(); const result = await applying; await stopping;
    assert.equal(result.sessionKey, sessionKey); assert.equal(result.error?.code, 'result_unknown'); assert.equal(closed, 1);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false); assert.equal(f.overrides.get(sessionKey), undefined);
    assert.equal((await f.storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
    assert.deepEqual(await readFile(f.storage.paths.planIndexFile), f.plans);
    assert.equal(await readFile(join(f.projectKey, 'original.txt'), 'utf8'), 'before\n');
    assert.deepEqual((await f.storage.cycleStore.getRecord('cycle'))?.planIds, ['original-plan']);
    t.diagnostic(JSON.stringify({ parent, sessionKey, duringSubmit, duringClose, closed }));
    assert.equal(duringSubmit.stopped, false, 'Bundle stop must retain admitted standalone apply while submit is held');
    assert.equal(duringClose.stopped, false, 'Bundle stop must retain admitted standalone apply while original close is held');
  } finally {
    release.resolve(); closeRelease.resolve();
    await Promise.allSettled([...(applying ? [applying] : []), ...(stopping ? [stopping] : [])]); await f.bundle.stop();
  }
});

test('W5 3320 disabled AO bundle stop drains selected original standalone event appends', async t => {
  const f = await fixture(), entered = deferred(), release = deferred();
  const native = new AlwaysOnEventStore(f.storage.paths), writes: Promise<void>[] = [], phases: string[] = [];
  f.storage.eventStore = { appendEvent(event) {
    phases.push(event.phase); entered.resolve();
    const pending = release.promise.then(() => native.appendEvent(event)); writes.push(pending); return pending;
  } };
  let control: AlwaysOnControlPort | undefined;
  f.bundle.attach({ updateSubsystems(update) { control = update.alwaysOnControl; }, agentGateway: {
    async *submitTurn() { yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() { assert.fail('No abort requested'); }, async closeSession() {},
  } });
  let applying: ReturnType<AlwaysOnControlPort['applyCycle']> | undefined, stopping: Promise<void> | undefined;
  let stopped = false;
  const completed = deferred(); let settled = false, result: Awaited<ReturnType<AlwaysOnControlPort['applyCycle']>> | undefined;
  try {
    await f.bundle.start(); assert.ok(control); applying = control.applyCycle(f.input);
    void applying.then(value => { result = value; settled = true; completed.resolve(); }, () => completed.resolve());
    await entered.promise;
    await Promise.race([completed.promise, new Promise<void>(done => setTimeout(done, 50))]);
    stopping = f.bundle.stop().then(() => { stopped = true; }); await tick();
    const beforeRelease = { settled, stopped, phases: [...phases], persisted: (await native.readEvents()).length };
    release.resolve(); await applying; await Promise.all(writes); await stopping;
    const events = await native.readEvents(); assert.deepEqual(events.map(e => e.phase).sort(), ['apply_completed', 'apply_started']);
    assert.equal(result?.error, undefined); assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
    assert.deepEqual(await readFile(f.storage.paths.planIndexFile), f.plans);
    t.diagnostic(JSON.stringify({ beforeRelease, persistedAfterRelease: events.length }));
    assert.equal(beforeRelease.stopped, false, 'Bundle stop must join original standalone event appends');
  } finally { release.resolve(); if (applying) await Promise.allSettled([applying]); await Promise.allSettled(writes); if (stopping) await stopping; await f.bundle.stop(); }
});
