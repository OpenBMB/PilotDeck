import assert from 'node:assert/strict';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { AlwaysOnControlPort } from '../../src/always-on/protocol/AlwaysOnControlPort.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));
const input = { projectKey: '/project', projectName: 'original', workCycleId: 'original' };
function fixture(failure: unknown[] = []) {
  const release = gate(); let stops = 0, sealed = false, created = 0;
  let published: AlwaysOnControlPort | undefined;
  const control = {
    async applyCycle() { if (sealed) throw new Error('sealed'); return { sessionKey: 'original' }; },
    async abortRun() { return { aborted: false, sessionKey: '', error: { code: 'not_configured', message: 'native unavailable' } }; },
    async rerunPlan() { return { runId: '', error: { code: 'not_configured', message: 'native unavailable' } }; },
    stop() { stops++; sealed = true; return release.promise.then(() => { if (failure.length) throw failure[0]; }); },
  };
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: '/unused',
    createStandaloneAlwaysOnControl() { created++; return control; } });
  bundle.attach({ agentGateway: {} as never, updateSubsystems(update) { published = update.alwaysOnControl; } });
  return { bundle, control, release, state: () => ({ stops, sealed, created, published }) };
}

test('W6 standalone stop seals exact published native handle and waits its original drain', async () => {
  const f = fixture(); await f.bundle.start(); const original = f.state().published;
  let settled = false; const stop = f.bundle.stop(); void stop.then(() => { settled = true; });
  try {
    assert.equal(f.bundle.stop(), stop); assert.equal(f.state().sealed, true);
    await tick(); assert.equal(f.state().published, undefined); assert.equal(settled, false);
    await assert.rejects(original!.applyCycle(input), /sealed/);
    assert.equal((await original!.abortRun({ projectKey: '/project', sessionKey: 'original' })).error?.code, 'not_configured');
  } finally { f.release.resolve(); await stop; }
  assert.equal(f.state().stops, 1); assert.equal(f.state().created, 1);
});

test('W6 standalone replacement waits original fallback drain before publishing replacement', async () => {
  const f = fixture(); await f.bundle.start(); let settled = false;
  const reload = f.bundle.reload({ config: {}, alwaysOnChanged: true, cronChanged: false });
  void reload.then(() => { settled = true; });
  try { await tick(); assert.equal(f.state().sealed, true); assert.equal(settled, false); assert.equal(f.state().created, 2); }
  finally { f.release.resolve(); await reload; await f.bundle.stop(); }
});

test('W6 standalone drain falsy rejection remains cached and prevents explicit restart', async () => {
  const f = fixture([false]); await f.bundle.start(); const stop = f.bundle.stop();
  const rejected = assert.rejects(stop, error => error === false); f.release.resolve(); await rejected;
  assert.equal(f.bundle.stop(), stop); await assert.rejects(f.bundle.start(), error => error === false);
  assert.equal(f.state().stops, 1); assert.equal(f.state().published, undefined);
});

test('W6 standalone failed publication waits exact fallback cleanup before startup rejects', async () => {
  const release = gate(), entered = gate(); const primary = new Error('original publication'); let stopped = 0;
  const control = { stop() { stopped++; entered.resolve(); return release.promise; } };
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: '/unused',
    createStandaloneAlwaysOnControl: () => control as unknown as AlwaysOnControlPort });
  bundle.attach({ agentGateway: {} as never, updateSubsystems(update) { if (update.alwaysOnControl) throw primary; } });
  let settled = false; const start = bundle.start().catch(error => { settled = true; return error; });
  await entered.promise;
  try { await tick(); assert.equal(settled, false); } finally { release.resolve(); }
  const error = await start; assert.equal(error.cause, primary); assert.deepEqual(error.errors, [primary]);
  await bundle.stop(); assert.equal(stopped, 1);
});

test('W6 standalone startup cleanup rejection remains one original failure in later shared stop', async () => {
  const primary = new Error('publication failed'); let stops = 0;
  const control = { stop() { stops++; return Promise.reject(false); } };
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: '/unused',
    createStandaloneAlwaysOnControl: () => control as unknown as AlwaysOnControlPort });
  bundle.attach({ agentGateway: {} as never, updateSubsystems(update) { if (update.alwaysOnControl) throw primary; } });
  await assert.rejects(bundle.start(), error => {
    assert.ok(error instanceof AggregateError); assert.equal(error.cause, primary);
    assert.deepEqual(error.errors, [primary, false]); return true;
  });
  const stop = bundle.stop();
  await assert.rejects(stop, error => error === false);
  assert.equal(bundle.stop(), stop); assert.equal(stops, 1);
  await assert.rejects(bundle.start(), error => error === false);
});

test('W6 standalone native replacement drains distinct old handles and leaves new generation usable', async () => {
  const home = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, 'native-fallback-generation-'));
  const projectKey = join(home, 'project');
  const entered = gate(), release = gate();
  const native = createNativeAlwaysOnProjectStorageProvider();
  const storage = native.create({ pilotHome: home, projectKey });
  const readRecord = storage.cycleStore.getRecord.bind(storage.cycleStore);
  let reads = 0;
  storage.cycleStore.getRecord = async id => { reads++; if (reads === 1) { entered.resolve(); await release.promise; } return readRecord(id); };
  const controls: ReturnType<typeof createStandaloneAlwaysOnControl>[] = [];
  let published: AlwaysOnControlPort | undefined;
  const bundle = new ProjectAutomationBundle({ config: {}, pilotHome: home,
    alwaysOnStorageProvider: { create: () => storage },
    createStandaloneAlwaysOnControl(deps) { const control = createStandaloneAlwaysOnControl(deps); controls.push(control); return control; } });
  bundle.attach({ agentGateway: { async *submitTurn() { assert.fail('missing cycle must not dispatch'); },
    async abortTurn() { assert.fail('no abort'); }, async closeSession() { assert.fail('no session acquired'); } },
    updateSubsystems(update) { published = update.alwaysOnControl; } });
  let applying: Promise<unknown> | undefined, reloading: Promise<unknown> | undefined;
  try {
    await bundle.start(); const original = published!;
    applying = original.applyCycle({ ...input, projectKey }); await entered.promise;
    let reloaded = false;
    reloading = bundle.reload({ config: {}, alwaysOnChanged: true, cronChanged: false }).then(() => { reloaded = true; });
    await tick(); assert.equal(reloaded, false);
    await assert.rejects(original.applyCycle({ ...input, projectKey }), /draining or stopped/);
    release.resolve();
    assert.deepEqual(await applying, { sessionKey: '', error: { code: 'cycle_not_found', message: 'Work cycle original not found' } });
    await reloading;
    const replacement = published!;
    assert.notEqual(replacement, original); assert.ok(controls.includes(replacement as typeof controls[number]));
    for (const retired of controls.filter(control => control !== replacement)) {
      await assert.rejects(retired.applyCycle({ ...input, projectKey }), /draining or stopped/);
    }
    const before = reads;
    assert.equal((await replacement.applyCycle({ ...input, projectKey })).error?.code, 'cycle_not_found');
    assert.equal(reads, before + 1);
    assert.equal((await replacement.abortRun({ projectKey, sessionKey: 'original' })).error?.code, 'not_configured');
    await bundle.stop(); await assert.rejects(replacement.applyCycle({ ...input, projectKey }), /draining or stopped/);
  } finally {
    release.resolve(); await Promise.allSettled([...(applying ? [applying] : []), ...(reloading ? [reloading] : [])]);
    await bundle.stop(); await rm(home, { recursive: true, force: true });
  }
});
