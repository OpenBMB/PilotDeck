import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';

function fixture({ stopFailure, failStart = false, startFailure }: { stopFailure: unknown; failStart?: boolean; startFailure?: unknown }) {
  let created = 0; let stops = 0; let starts = 0; const updates: any[] = [];
  const bundle = new ProjectAutomationBundle({ config: { cron: defaultCronConfig() }, pilotHome: resolve('.w6-automation-falsy'),
    createCronManager() {
      const generation = ++created;
      return { getTools: () => [], bindAgentGateway() {}, async start() { starts++; if (failStart) throw startFailure; },
        async stop() { stops++; if (generation === 1) throw stopFailure; } } as any;
    }, createStandaloneAlwaysOnControl: () => ({} as any) });
  bundle.attach({ agentGateway: {} as any, updateSubsystems: update => updates.push(update) });
  return { bundle, updates, counts: () => ({ created, stops, starts }) };
}

for (const failure of [undefined, false, 0, '', null]) {
  test(`automation final stop preserves exact falsy rejection ${String(failure)} and cached failure`, async () => {
    const f = fixture({ stopFailure: failure }); await f.bundle.start();
    const stop = f.bundle.stop(); const result = await stop.then(() => ({ success: true }), error => ({ error }));
    assert.ok('error' in result); assert.equal(result.error, failure);
    assert.equal(f.bundle.stop(), stop);
    await assert.rejects(f.bundle.start(), error => error === failure);
    assert.deepEqual(f.counts(), { created: 1, stops: 1, starts: 1 });
    assert.equal(f.updates.at(-1).cron, undefined);
  });
  test(`automation reload refuses replacement after falsy prior stop ${String(failure)}`, async () => {
    const f = fixture({ stopFailure: failure }); await f.bundle.start();
    const result = await f.bundle.reload({ config: { cron: defaultCronConfig() }, cronChanged: true, alwaysOnChanged: false })
      .then(() => ({ success: true }), error => ({ error }));
    assert.ok('error' in result); assert.equal(result.error.name, 'AggregateError');
    assert.deepEqual(Array.from(result.error.errors), [failure]);
    assert.equal(f.counts().starts, 1, 'candidate cannot start after prior stop refusal');
    assert.equal(f.updates.at(-1).cron, undefined);
    await f.bundle.stop().catch(() => {});
  });
}

for (const primary of [undefined, false]) test(`automation startup aggregates original falsy primary ${String(primary)} and cleanup`, async () => {
  const cleanup = new Error('original partial cleanup');
  const f = fixture({ failStart: true, startFailure: primary, stopFailure: cleanup });
  await assert.rejects(f.bundle.start(), error => {
    assert.equal(error.name, 'AggregateError'); assert.deepEqual(Array.from(error.errors), [primary, cleanup]); return true;
  });
});

for (const failure of [undefined, false]) test(`automation stop joins held candidate then preserves falsy final failure ${String(failure)}`, async () => {
  let release!: () => void, entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const admission = new Promise<void>(resolve => { entered = resolve; });
  let created = 0, stopped = 0; const updates: any[] = [];
  const bundle = new ProjectAutomationBundle({ config: { cron: defaultCronConfig() }, pilotHome: resolve('.w6-automation-falsy'),
    createCronManager() { const generation = ++created;
      return { getTools: () => [], bindAgentGateway() {}, async start() { if (generation === 2) { entered(); await gate; } },
        async stop() { stopped++; if (generation === 2) throw failure; } } as any;
    }, createStandaloneAlwaysOnControl: () => ({} as any) });
  bundle.attach({ agentGateway: {} as any, updateSubsystems: update => updates.push(update) });
  await bundle.start();
  const reload = bundle.reload({ config: { cron: defaultCronConfig() }, cronChanged: true, alwaysOnChanged: false });
  await admission; let settled = false;
  const stop = bundle.stop(); const result = stop.then(() => ({ success: true }), error => ({ error }));
  void result.then(() => { settled = true; }); assert.equal(bundle.stop(), stop);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
  release(); await reload; const outcome = await result;
  assert.ok('error' in outcome); assert.equal(outcome.error, failure);
  assert.equal(bundle.stop(), stop); assert.equal(stopped, 2);
  assert.equal(updates.at(-1).cron, undefined);
});

for (const primary of [undefined, false]) test(`automation failed replacement preserves falsy primary and cleanup ${String(primary)}`, async () => {
  const cleanup = new Error('original candidate cleanup'); let created = 0;
  const updates: any[] = [];
  const bundle = new ProjectAutomationBundle({ config: { cron: defaultCronConfig() }, pilotHome: resolve('.w6-automation-falsy'),
    createCronManager() { const generation = ++created;
      return { getTools: () => [], bindAgentGateway() {}, async start() { if (generation === 2) throw primary; },
        async stop() { if (generation === 2) throw cleanup; } } as any;
    }, createStandaloneAlwaysOnControl: () => ({} as any) });
  bundle.attach({ agentGateway: {} as any, updateSubsystems: update => updates.push(update) });
  await bundle.start();
  await assert.rejects(bundle.reload({ config: { cron: defaultCronConfig() }, cronChanged: true, alwaysOnChanged: false }), error => {
    assert.equal(error.cause, primary); assert.deepEqual(Array.from(error.errors), [primary, cleanup]); return true;
  });
  assert.equal(created, 3); assert.ok(updates.at(-1).cron); await bundle.stop();
});
