import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {defaultAlwaysOnConfig} from '../../src/always-on/config/parseAlwaysOnConfig.js';
import {createAlwaysOnRuntime} from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import {createNativeAlwaysOnProjectStorageProvider} from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import {DiscoveryScheduler} from '../../src/always-on/runtime/DiscoveryScheduler.js';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';
import {WorkCycleStore} from '../../src/always-on/storage/WorkCycleStore.js';

function fixture(mode) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `ao-startup-${mode}-`));
  const projectKey = path.join(home, 'project'), workspace = path.join(home, 'workspace');
  fs.mkdirSync(projectKey); fs.mkdirSync(workspace);
  const paths = resolveAlwaysOnPaths({pilotHome: home, projectKey});
  fs.mkdirSync(paths.projectDir, {recursive: true});
  fs.writeFileSync(paths.stateFile, JSON.stringify({schemaVersion: 1, todayKey: '2026-10-29', todayRunCount: 4,
    consecutiveFailures: 0, currentWorkspace: {runId: 'legacy-parent', cwd: workspace,
      strategy: 'snapshot-copy', metadata: {original: true}}}));
  const config = defaultAlwaysOnConfig();
  config.trigger.tickIntervalMinutes = 60; config.projects = {[projectKey]: {enabled: true}};
  let effects = 0;
  const runtime = createAlwaysOnRuntime({pilotHome: home, projectKey, config, skipToolCreation: true,
    now: () => new Date('2026-10-29T00:00:00Z'), logger: {info() {}, warn() {}}});
  runtime.bindAgentGateway({async *submitTurn() { effects++; }, async abortTurn() { effects++; },
    async closeSession() { effects++; }});
  return {home, paths, workspace, runtime, effects: () => effects};
}

function capture(file) {
  return fs.existsSync(file) ? {bytes: fs.readFileSync(file).toString('base64'),
    mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)} : null;
}

test('W5 native AO startup migrates legacy linkage before scheduler and cold restart is no-write', async () => {
  const f = fixture('valid'), schedulerStart = DiscoveryScheduler.prototype.start;
  let starts = 0;
  DiscoveryScheduler.prototype.start = function () {
    starts++;
    const state = JSON.parse(fs.readFileSync(f.paths.stateFile));
    assert.ok(state.activeWorkCycleId, 'Native migration must finish before scheduler startup');
    assert.equal(state.currentWorkspace, undefined);
    return schedulerStart.call(this);
  };
  try {
    await f.runtime.start();
    const state = JSON.parse(fs.readFileSync(f.paths.stateFile));
    const cycles = JSON.parse(fs.readFileSync(f.paths.cycleIndexFile)).cycles;
    assert.equal(cycles.length, 1); assert.equal(cycles[0].id, state.activeWorkCycleId);
    assert.equal(cycles[0].createdByRunId, 'legacy-parent');
    assert.equal(cycles[0].workspace.cwd, f.workspace); assert.equal(state.todayRunCount, 4);
    assert.deepEqual(cycles[0].workspace.metadata, {original: true});
    const before = [capture(f.paths.stateFile), capture(f.paths.cycleIndexFile)];
    await f.runtime.start();
    assert.deepEqual([capture(f.paths.stateFile), capture(f.paths.cycleIndexFile)], before);
    assert.equal(f.effects(), 0);
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({starts, state, cycles, effects: f.effects()}));
  } finally { DiscoveryScheduler.prototype.start = schedulerStart; await f.runtime.stop(); }
});

test('W5 native AO startup refuses invalid migration before scheduler and can explicitly retry corrected input', async () => {
  const f = fixture('invalid'), schedulerStart = DiscoveryScheduler.prototype.start;
  fs.mkdirSync(path.dirname(f.paths.planIndexFile), {recursive: true});
  fs.writeFileSync(f.paths.planIndexFile, '{"schemaVersion":1,');
  const before = [capture(f.paths.stateFile), capture(f.paths.planIndexFile)];
  let starts = 0;
  DiscoveryScheduler.prototype.start = function () { starts++; return schedulerStart.call(this); };
  try {
    let error;
    try { await f.runtime.start(); } catch (failure) { error = failure; }
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({error: error?.message ?? null, starts,
      before, after: [capture(f.paths.stateFile), capture(f.paths.planIndexFile)], cycle: capture(f.paths.cycleIndexFile)}));
    assert.ok(error, 'Invalid migration input must refuse native startup');
    assert.match(error.message, /Invalid Always-On plan index JSON/);
    assert.equal(starts, 0); assert.equal(f.effects(), 0);
    assert.deepEqual([capture(f.paths.stateFile), capture(f.paths.planIndexFile)], before);
    assert.equal(fs.existsSync(f.paths.cycleIndexFile), false);
    fs.writeFileSync(f.paths.planIndexFile, JSON.stringify({schemaVersion: 1, plans: []}));
    await f.runtime.start(); assert.equal(starts, 1);
    assert.ok(JSON.parse(fs.readFileSync(f.paths.stateFile)).activeWorkCycleId);
  } finally { DiscoveryScheduler.prototype.start = schedulerStart; await f.runtime.stop(); }
});

test('W5 native AO concurrent startup joins migration and stop drains it without starting scheduler', async () => {
  const f = fixture('held'), migrate = WorkCycleStore.prototype.migrateFromLegacy;
  const schedulerStart = DiscoveryScheduler.prototype.start;
  let release, calls = 0, starts = 0;
  const held = new Promise(resolve => { release = resolve; });
  WorkCycleStore.prototype.migrateFromLegacy = async function () { calls++; await held; return migrate.call(this); };
  DiscoveryScheduler.prototype.start = function () { starts++; return schedulerStart.call(this); };
  let first, second, stopping;
  try {
    first = f.runtime.start(); second = f.runtime.start();
    const results = Promise.allSettled([first, second]);
    await Promise.resolve();
    let stopped = false;
    stopping = f.runtime.stop().then(() => { stopped = true; });
    await Promise.resolve(); await Promise.resolve();
    const observed = {calls, starts, stopped};
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify(observed));
    assert.equal(calls, 1, 'Concurrent starts must share one migration');
    assert.equal(starts, 0); assert.equal(stopped, false, 'Stop must join admitted startup migration');
    release(); await results; await stopping;
    assert.equal(starts, 0); assert.equal(f.effects(), 0);
  } finally {
    release(); await Promise.allSettled([first, second, stopping]);
    WorkCycleStore.prototype.migrateFromLegacy = migrate;
    DiscoveryScheduler.prototype.start = schedulerStart;
    await f.runtime.stop();
  }
});

test('W5 AO cold startup is no-write and a custom provider can omit legacy migration', async () => {
  const f = fixture('cold-custom');
  await f.runtime.start(); await f.runtime.stop();
  const before = [capture(f.paths.stateFile), capture(f.paths.cycleIndexFile)];
  const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 60;
  config.projects = {[f.paths.projectKey]: {enabled: true}};
  for (const custom of [false, true]) {
    const provider = createNativeAlwaysOnProjectStorageProvider();
    const runtime = createAlwaysOnRuntime({pilotHome: f.home, projectKey: f.paths.projectKey, config,
      skipToolCreation: true, now: () => new Date('2026-10-29T00:00:00Z'), logger: {info() {}, warn() {}},
      ...(custom ? {alwaysOnStorageProvider: {create(input) {
        const storage = provider.create(input);
        const {getRecord, create, addPlan, updateStatus} = storage.cycleStore;
        return {...storage, moduleAssembly: undefined, cycleStore: {
          getRecord: getRecord.bind(storage.cycleStore), create: create.bind(storage.cycleStore),
          addPlan: addPlan.bind(storage.cycleStore), updateStatus: updateStatus.bind(storage.cycleStore),
        }};
      }}} : {})});
    let effects = 0;
    runtime.bindAgentGateway({async *submitTurn() { effects++; }, async abortTurn() { effects++; },
      async closeSession() { effects++; }});
    try { await runtime.start(); } finally { await runtime.stop(); }
    assert.deepEqual([capture(f.paths.stateFile), capture(f.paths.cycleIndexFile)], before);
    assert.equal(effects, 0);
  }
  fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({coldNativeAndCustom: true,
    customMigrationAbsent: true, before, after: [capture(f.paths.stateFile), capture(f.paths.cycleIndexFile)]}));
});
