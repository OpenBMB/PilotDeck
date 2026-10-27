import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { PilotDeckServerBootstrapBundle } from '../../src/cli/PilotDeckServerBootstrapBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { mkdir, mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

function deferred() { let release!: () => void; const promise = new Promise<void>(resolve => { release = resolve; }); return { promise, release }; }
function fixture(hooks: { start?: () => Promise<void>; stop?: () => Promise<void> } = {}) {
  const events: string[] = [], updates: any[] = [];
  const bundle = new ProjectAutomationBundle({ config: { cron: defaultCronConfig() }, pilotHome: resolve('.w6-automation-reentry'),
    createCronManager: () => ({ getTools: () => [], bindAgentGateway() {},
      start() { events.push('start'); return hooks.start?.() ?? Promise.resolve(); },
      stop() { events.push('stop'); return hooks.stop?.() ?? Promise.resolve(); } } as any),
    createStandaloneAlwaysOnControl: () => ({} as any) });
  bundle.attach({ agentGateway: {} as any, updateSubsystems: update => updates.push(update) });
  return { bundle, events, updates };
}

test('synchronous provider start callback stop joins the exact admitted startup', async () => {
  const gate = deferred(); let reentrant!: Promise<void>, stopped = false;
  const f = fixture({ start() { reentrant = f.bundle.stop(); void reentrant.then(() => { stopped = true; }); return gate.promise; } });
  const start = f.bundle.start();
  assert.ok(reentrant); const same = f.bundle.stop();
  await new Promise(resolve => setImmediate(resolve));
  const before = { stopped, events: [...f.events], updates: f.updates.length };
  gate.release(); await start; await Promise.all([reentrant, same]);
  assert.equal(before.stopped, false); assert.deepEqual(before.events, ['start']); assert.equal(before.updates, 0);
  assert.equal(reentrant, same); assert.deepEqual(f.events, ['start', 'stop']);
  assert.equal(f.updates.at(-1).cron, undefined);
  const count = f.updates.length; await new Promise(resolve => setImmediate(resolve)); assert.equal(f.updates.length, count);
});

test('synchronous provider stop callback rejoins the cached exact stop before callback invocation', async () => {
  const gate = deferred(); let reentrant!: Promise<void>, callbacks = 0;
  const f = fixture({ stop() { if (++callbacks === 1) reentrant = f.bundle.stop(); return gate.promise; } });
  await f.bundle.start(); const stop = f.bundle.stop(); const immediateCalls = callbacks;
  gate.release(); await Promise.all([stop, reentrant]);
  assert.equal(immediateCalls, 1); assert.equal(reentrant, stop); assert.deepEqual(f.events, ['start', 'stop']);
});

for (const failure of [new Error('startup cleanup refused'), undefined, false]) {
  test(`startup rollback refusal survives later shared stop and refuses restart ${String(failure)}`, async () => {
    const primary = new Error('partial startup');
    const f = fixture({ async start() { throw primary; }, async stop() { throw failure; } });
    await assert.rejects(f.bundle.start(), error => {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.cause, primary); assert.deepEqual(Array.from(error.errors), [primary, failure]); return true;
    });
    const stop = f.bundle.stop(); const again = f.bundle.stop();
    const outcome = await stop.then(() => ({ success: true }), error => ({ error }));
    assert.ok('error' in outcome); assert.equal(outcome.error, failure); assert.equal(again, stop);
    await assert.rejects(f.bundle.start(), error => error === failure);
    assert.deepEqual(f.events, ['start', 'stop'], 'failed rollback is retained without hidden retry');
  });
}

test('original server bootstrap observes startup rollback cleanup refusal separately from startup failure', async () => {
  const primary = new Error('partial startup'), cleanup = new Error('provider cleanup');
  const f = fixture({ async start() { throw primary; }, async stop() { throw cleanup; } });
  const warnings: unknown[] = [], events: string[] = [];
  const bootstrap = new PilotDeckServerBootstrapBundle({ automation: f.bundle,
    async disposeGateway() { events.push('gateway'); }, telemetry: { async shutdown() { events.push('telemetry'); } },
    warn(_message, error) { warnings.push(error); } });
  await assert.rejects(bootstrap.startAutomation(), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, primary); assert.deepEqual(Array.from(error.errors), [primary, cleanup]); return true;
  });
  assert.deepEqual(warnings, [cleanup]); assert.deepEqual(events, ['gateway', 'telemetry']);
  assert.deepEqual(f.events, ['start', 'stop']);
});

for (const queued of ['start', 'reload']) test(`queued ${queued} retains failed startup ownership without further provider callbacks`, async () => {
  const gate = deferred(), primary = new Error('startup failed'), cleanup = new Error('rollback failed');
  const f = fixture({ async start() { await gate.promise; throw primary; }, async stop() { throw cleanup; } });
  const first = f.bundle.start().then(() => undefined, error => error);
  const next = (queued === 'start' ? f.bundle.start() : f.bundle.reload({
    config: {}, cronChanged: true, alwaysOnChanged: false,
  })).then(() => ({ success: true }), error => ({ error }));
  gate.release(); await first; const outcome = await next;
  await f.bundle.stop().catch(() => {});
  assert.ok('error' in outcome); assert.equal(outcome.error, cleanup);
  assert.deepEqual(f.events, ['start', 'stop']);
});

for (const family of ['cron', 'alwaysOn'] as const) test(`native ${family} restart creates a fresh bound manager and preserves stopped refusal`, async t => {
  const root = resolve('.w6-automation-native-restart'); await mkdir(root, { recursive: true });
  const home = await mkdtemp(join(root, 'owned-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const ao = defaultAlwaysOnConfig(); ao.projects = { [projectKey]: { enabled: true } };
  const managers: any[] = [], updates: any[] = [];
  const bundle = new ProjectAutomationBundle({ pilotHome: home,
    config: family === 'cron' ? { cron: defaultCronConfig() } : { alwaysOn: ao },
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} },
    createCronManager(options) { const manager = createCronManager(options); managers.push(manager); return manager; },
    createAlwaysOnManager(options) { const manager = createAlwaysOnManager(options); managers.push(manager); return manager; },
  });
  bundle.attach({ updateSubsystems: update => updates.push(update), agentGateway: {
    async *submitTurn() { assert.fail('restart cannot dispatch a real turn'); },
    async abortTurn() { assert.fail('no active run'); }, async closeSession() {},
  } });
  t.after(async () => { await bundle.stop().catch(() => {}); await Promise.all(managers.map(m => m.stop().catch(() => {})));
    await rm(home, { recursive: true, force: true }); await rmdir(root).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; }); });
  await bundle.start(); const old = managers[0];
  let before: Buffer | undefined, taskId: string | undefined;
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  if (family === 'cron') {
    const { task } = await updates.at(-1).cron.createTask({ projectKey, message: 'durable future task',
      schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
    taskId = task.taskId; before = await readFile(paths.tasksFile);
  }
  await bundle.stop(); const restart = await bundle.start();
  assert.equal(restart[family], true); assert.equal(managers.length, 2); assert.notEqual(managers[1], old);
  await assert.rejects(old.start(), /draining/);
  if (family === 'cron') {
    assert.equal(updates.at(-1).cron, managers[1]);
    assert.ok((await managers[1].listTasks({ projectKey })).tasks.some((task: any) => task.taskId === taskId));
    assert.deepEqual(JSON.parse((await readFile(paths.tasksFile)).toString()), JSON.parse(before!.toString()));
  } else assert.equal(updates.at(-1).alwaysOnControl, managers[1]);
});

for (const retry of ['direct', 'queued']) test(`native partial startup rollback permits ${retry} fresh retry with selected bindings retained`, async t => {
  const root = resolve('.w6-automation-native-retry'); await mkdir(root, { recursive: true });
  const home = await mkdtemp(join(root, 'owned-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const ao = defaultAlwaysOnConfig(); ao.projects = { [projectKey]: { enabled: true } };
  const config = { alwaysOn: ao, cron: { ...defaultCronConfig(), timezone: 'Asia/Shanghai', maxConcurrentRuns: 2 } };
  const nativeCronStorage = createNativeCronProjectStorageProvider(), aoStorage = createNativeAlwaysOnProjectStorageProvider();
  const entered = deferred(), release = deferred(), primary = new Error('selected migration failed once');
  let migrations = 0;
  const cronStorage = { ...nativeCronStorage, async migrateLegacy(input: any) {
    if (++migrations === 1) { entered.release(); await release.promise; throw primary; }
    await nativeCronStorage.migrateLegacy(input);
  } };
  const managers: any[] = [], cronOptions: any[] = [], aoOptions: any[] = [], updates: any[] = [];
  const gateway = { async *submitTurn() { assert.fail('retry cannot dispatch a turn'); },
    async abortTurn() { assert.fail('no active run'); }, async closeSession() {} };
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config,
    cronStorageProvider: cronStorage, alwaysOnStorageProvider: aoStorage,
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} },
    createCronManager(options) { cronOptions.push(options); const m = createCronManager(options); managers.push(m); return m; },
    createAlwaysOnManager(options) { aoOptions.push(options); const m = createAlwaysOnManager(options); managers.push(m); return m; },
  });
  bundle.attach({ agentGateway: gateway, updateSubsystems: update => updates.push(update) });
  t.after(async () => { release.release(); await bundle.stop().catch(() => {});
    await Promise.all(managers.map(m => m.stop().catch(() => {}))); await rm(home, { recursive: true, force: true });
    await rmdir(root).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; }); });
  const first = bundle.start().then(() => undefined, error => error); await entered.promise;
  const queued = retry === 'queued' ? bundle.start() : undefined;
  release.release(); const failure = await first;
  assert.equal(failure.cause, primary); assert.deepEqual(Array.from(failure.errors), [primary]);
  assert.deepEqual(await (queued ?? bundle.start()), { alwaysOn: true, cron: true });
  assert.equal(managers.length, 4); assert.equal(migrations, 2);
  for (const old of managers.slice(0, 2)) await assert.rejects(old.start(), /draining/);
  assert.equal(updates.length, 1); assert.equal(updates[0].alwaysOnControl, managers[2]); assert.equal(updates[0].cron, managers[3]);
  for (const [before, after] of [[aoOptions[0], aoOptions[1]], [cronOptions[0], cronOptions[1]]]) {
    assert.notEqual(before, after); assert.equal(before.config, after.config); assert.equal(after.pilotHome, home);
    assert.equal(after.sessionOverrides, before.sessionOverrides);
  }
  assert.equal(aoOptions[1].alwaysOnStorageProvider, aoStorage); assert.equal(cronOptions[1].cronStorageProvider, cronStorage);
  assert.equal(aoOptions[1].sessionCatalog, aoOptions[0].sessionCatalog);
  assert.equal(aoOptions[1].sessionTranscriptReader, aoOptions[0].sessionTranscriptReader);
  const { task } = await updates[0].cron.createTask({ projectKey, message: 'fresh bound retry',
    schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
  assert.ok((await updates[0].cron.listTasks({ projectKey })).tasks.some((row: any) => row.taskId === task.taskId));
});

test('old stop waiters cannot clear a newer reentrant stop generation', async () => {
  const oldStop = deferred(), restart = deferred(); let starts = 0, stops = 0, reentrant!: Promise<void>;
  const f = fixture({ start() {
    if (++starts === 2) { reentrant = f.bundle.stop(); return restart.promise; }
    return Promise.resolve();
  }, stop() { return ++stops === 1 ? oldStop.promise : Promise.resolve(); } });
  await f.bundle.start(); const original = f.bundle.stop();
  const first = f.bundle.start().then(value => ({ value }), error => ({ error }));
  const second = f.bundle.start().then(value => ({ value }), error => ({ error }));
  oldStop.release(); await original; await new Promise(resolve => setImmediate(resolve));
  const observed = f.bundle.stop(); const shared = observed === reentrant;
  restart.release(); const results = await Promise.all([first, second]); await Promise.all([observed, reentrant]);
  assert.ok(shared, 'old start continuation must retain the newer exact stop promise');
  assert.equal(stops, 2, 'one cleanup per owned generation');
  assert.ok('value' in results[0]); assert.ok('error' in results[1]); assert.match(results[1].error.message, /stopping/);
  assert.equal(f.updates.at(-1).cron, undefined);
});

test('multiple startup rollback failures retain ordered falsy cleanup across queued calls and shared stop', async () => {
  const gate = deferred(), primary = new Error('partial combined startup');
  const events: string[] = [], ao = defaultAlwaysOnConfig(); ao.projects = { '/unused-owned-project': { enabled: true } };
  const bundle = new ProjectAutomationBundle({ config: { alwaysOn: ao, cron: defaultCronConfig() },
    pilotHome: resolve('.w6-automation-multiple-cleanup'),
    createAlwaysOnManager: () => ({ getTools: () => [], bindAgentGateway() {},
      async start() { events.push('ao:start'); }, async stop() { events.push('ao:stop'); throw false; } } as any),
    createCronManager: () => ({ getTools: () => [], bindAgentGateway() {},
      async start() { events.push('cron:start'); await gate.promise; throw primary; },
      async stop() { events.push('cron:stop'); throw undefined; } } as any) });
  bundle.attach({ agentGateway: {} as any, updateSubsystems() {} });
  const first = bundle.start().then(() => undefined, error => error);
  const queuedStart = bundle.start().then(() => undefined, error => error);
  const queuedReload = bundle.reload({ config: {}, alwaysOnChanged: true, cronChanged: true }).then(() => undefined, error => error);
  const stop = bundle.stop(), shared = bundle.stop(); const stopped = stop.then(() => undefined, error => error);
  gate.release(); const initial = await first, cleanup = await stopped;
  assert.equal(initial.cause, primary); assert.deepEqual(Array.from(initial.errors), [primary, undefined, false]);
  assert.equal(shared, stop); assert.equal(bundle.stop(), stop);
  assert.deepEqual(Array.from(cleanup.errors), [undefined, false]);
  for (const failure of await Promise.all([queuedStart, queuedReload])) {
    assert.ok(failure instanceof AggregateError); assert.deepEqual(Array.from(failure.errors), [undefined, false]);
  }
  await assert.rejects(bundle.start(), error => error === cleanup);
  assert.deepEqual(events, ['ao:start', 'cron:start', 'cron:stop', 'ao:stop']);
});
