import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

function fixture(hooks: {
  start?: (generation: number) => Promise<void>;
  stop?: (generation: number) => Promise<void>;
  publish?: (generation: number | undefined) => void;
} = {}) {
  let created = 0;
  const events: string[] = [], providers: any[] = [], updates: any[] = [];
  const bundle = new ProjectAutomationBundle({
    config: { cron: defaultCronConfig() }, pilotHome: resolve('.w6-automation-publication'),
    createCronManager() {
      const generation = ++created;
      const provider = {
        getTools: () => [], bindAgentGateway() {},
        async start() { events.push(`start:${generation}`); await hooks.start?.(generation); },
        async stop() { events.push(`stop:${generation}`); await hooks.stop?.(generation); },
      };
      providers.push(provider); return provider as any;
    },
    createStandaloneAlwaysOnControl: () => ({} as any),
  });
  bundle.attach({ agentGateway: {} as any, updateSubsystems(update) {
    updates.push(update);
    hooks.publish?.(update.cron === undefined ? undefined : providers.indexOf(update.cron) + 1);
  } });
  const reload = () => bundle.reload({ config: { cron: defaultCronConfig() }, cronChanged: true, alwaysOnChanged: false });
  return { bundle, reload, events, updates };
}

for (const primary of [new Error('publication refused'), undefined, false]) {
  test(`startup publication failure drains admitted provider and preserves ${String(primary)}`, async () => {
    const cleanup = deferred(); let settled = false;
    const f = fixture({
      publish(generation) { if (generation === 1) throw primary; },
      async stop() { await cleanup.promise; },
    });
    const result = f.bundle.start().then(() => ({ success: true }), error => ({ error }));
    void result.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve));
    const admittedCleanup = f.events.includes('stop:1'); const beforeRelease = settled;
    cleanup.release();
    const outcome = await result;
    assert.equal(admittedCleanup, true, 'failed publication must release the exact started provider');
    assert.equal(beforeRelease, false);
    assert.equal(settled, true);
    assert.ok('error' in outcome);
    assert.deepEqual(Array.from(outcome.error.errors), [primary]); assert.equal(outcome.error.cause, primary);
    assert.deepEqual(f.events, ['start:1', 'stop:1']);
    assert.equal(f.updates.at(-1).cron, undefined);
    await f.bundle.stop(); assert.equal(f.events.filter(event => event === 'stop:1').length, 1);
  });
}

test('startup publication rollback waits cleanup and retains publication, provider and unpublish failures', async () => {
  const primary = new Error('publish'), provider = new Error('stop'), unpublish = false;
  const cleanup = deferred(); let settled = false;
  const f = fixture({ publish(generation) { if (generation) throw primary; throw unpublish; },
    async stop() { await cleanup.promise; throw provider; } });
  const result = f.bundle.start().then(() => ({ success: true }), error => ({ error }));
  void result.then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  const didEnter = f.events.includes('stop:1'); const beforeRelease = settled;
  cleanup.release(); const outcome = await result;
  assert.equal(didEnter, true); assert.equal(beforeRelease, false);
  assert.ok('error' in outcome); assert.equal(outcome.error.cause, primary);
  assert.deepEqual(Array.from(outcome.error.errors), [primary, provider, unpublish]);
});

for (const restorePhase of ['start', 'publish']) {
  test(`failed restoration ${restorePhase} drains exact restored provider before reload settles`, async () => {
    const primary = new Error('candidate start'), restore = new Error('restore failure');
    const cleanup = deferred(); let settled = false;
    const f = fixture({
      async start(generation) { if (generation === 2) throw primary; if (generation === 3 && restorePhase === 'start') throw restore; },
      publish(generation) { if (generation === 3 && restorePhase === 'publish') throw restore; },
      async stop(generation) { if (generation === 3) await cleanup.promise; },
    });
    await f.bundle.start();
    const result = f.reload().then(() => ({ success: true }), error => ({ error }));
    void result.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve));
    const didEnter = f.events.includes('stop:3'); const beforeRelease = settled;
    cleanup.release(); const outcome = await result;
    assert.equal(didEnter, true, 'restoration cleanup must retain its local provider'); assert.equal(beforeRelease, false);
    assert.ok('error' in outcome); assert.equal(outcome.error.cause, primary);
    assert.deepEqual(Array.from(outcome.error.errors), [primary, restore]);
    assert.deepEqual(f.events, ['start:1', 'stop:1', 'start:2', 'stop:2', 'start:3', 'stop:3']);
    assert.equal(f.updates.at(-1).cron, undefined);
    await f.bundle.stop(); assert.equal(f.events.filter(event => event === 'stop:3').length, 1);
  });
}

test('failed restoration retains all candidate, restored-provider and unpublication errors in order', async () => {
  const primary = new Error('candidate'), candidateCleanup = false, restore = undefined, restoreCleanup = new Error('restored stop');
  const unpublish = new Error('final unpublish'); let clears = 0;
  const f = fixture({ async start(generation) { if (generation === 2) throw primary; if (generation === 3) throw restore; },
    async stop(generation) { if (generation === 2) throw candidateCleanup; if (generation === 3) throw restoreCleanup; },
    publish(generation) { if (generation === undefined && ++clears > 1) throw unpublish; } });
  await f.bundle.start();
  await assert.rejects(f.reload(), error => {
    assert.equal(error.cause, primary);
    assert.deepEqual(Array.from(error.errors), [primary, candidateCleanup, restore, restoreCleanup, unpublish]); return true;
  });
  assert.ok(f.events.includes('stop:3'));
  await f.bundle.stop().catch(() => {});
});

for (const providerFailure of [new Error('provider stop'), undefined, false]) {
  test(`final unpublication preserves original provider cleanup rejection ${String(providerFailure)}`, async () => {
    const unpublish = new Error('unpublish refused');
    const f = fixture({ async stop() { throw providerFailure; }, publish(generation) { if (generation === undefined) throw unpublish; } });
    await f.bundle.start(); const stop = f.bundle.stop();
    await assert.rejects(stop, error => {
      assert.deepEqual(Array.from(error.errors), [providerFailure, unpublish]); return true;
    });
    assert.equal(f.bundle.stop(), stop);
    await assert.rejects(f.bundle.start(), error => { assert.deepEqual(Array.from(error.errors), [providerFailure, unpublish]); return true; });
    assert.deepEqual(f.events, ['start:1', 'stop:1']);
  });
}

test('unpublication-only failure preserves its exact value and cached final stop', async () => {
  const f = fixture({ publish(generation) { if (generation === undefined) throw false; } });
  await f.bundle.start(); const stop = f.bundle.stop();
  await assert.rejects(stop, error => error === false); assert.equal(f.bundle.stop(), stop);
});

test('stop joins failed restoration cleanup before final unpublication and keeps admission sealed', async () => {
  const primary = new Error('candidate'), restore = new Error('restoration');
  const cleanup = deferred(); let reloadSettled = false, stopSettled = false;
  const f = fixture({ async start(generation) { if (generation === 2) throw primary; if (generation === 3) throw restore; },
    async stop(generation) { if (generation === 3) await cleanup.promise; } });
  await f.bundle.start();
  const reload = f.reload().then(() => ({ success: true }), error => ({ error }));
  void reload.then(() => { reloadSettled = true; });
  await new Promise(resolve => setImmediate(resolve));
  const cleanupEntered = f.events.includes('stop:3');
  const stop = f.bundle.stop(); assert.equal(f.bundle.stop(), stop);
  void stop.then(() => { stopSettled = true; });
  await new Promise(resolve => setImmediate(resolve));
  const beforeRelease = { reloadSettled, stopSettled, updates: f.updates.length };
  await assert.rejects(f.reload(), /stopping/);
  cleanup.release(); const result = await reload; await stop;
  assert.equal(cleanupEntered, true); assert.equal(beforeRelease.reloadSettled, false); assert.equal(beforeRelease.stopSettled, false);
  assert.ok('error' in result); assert.deepEqual(Array.from(result.error.errors), [primary, restore]);
  assert.equal(f.events.filter(event => event === 'stop:3').length, 1);
  assert.equal(f.updates.at(-1).cron, undefined); assert.ok(f.updates.length > beforeRelease.updates);
});
