import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {defaultAlwaysOnConfig} from '../../src/always-on/config/parseAlwaysOnConfig.js';
import {createAlwaysOnRuntime} from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import {DiscoveryScheduler} from '../../src/always-on/runtime/DiscoveryScheduler.js';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';
import {DiscoveryStateStore} from '../../src/always-on/storage/DiscoveryStateStore.js';

const [mode, home, output] = process.argv.slice(2);
const projectKey = path.join(home, 'project');
const paths = resolveAlwaysOnPaths({pilotHome: home, projectKey});
const capture = file => ({bytes: fs.readFileSync(file).toString('base64'),
  mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)});
if (mode === 'writer') {
  const {DatabaseSync} = await import('node:sqlite');
  const originalExec = DatabaseSync.prototype.exec;
  let busyObserved = false;
  DatabaseSync.prototype.exec = function (sql) {
    try { return originalExec.call(this, sql); }
    catch (error) {
      if (sql === 'BEGIN IMMEDIATE' && [5, 6].includes(error.errcode) && !busyObserved) {
        busyObserved = true; process.send({type: 'blocked', pid: process.pid, code: error.errcode});
      }
      throw error;
    }
  };
  let state;
  try { state = await new DiscoveryStateStore(paths).markFireStarted('concurrent-parent', new Date('2026-10-29T00:00:00Z')); }
  finally { DatabaseSync.prototype.exec = originalExec; }
  assert.equal(busyObserved, true);
  fs.writeFileSync(output, JSON.stringify({pid: process.pid, state, busyObserved}));
  process.send({type: 'completed', pid: process.pid});
} else {
  const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 60;
  config.projects = {[projectKey]: {enabled: true}};
  const before = [paths.stateFile, paths.cycleIndexFile, paths.planIndexFile].map(capture);
  const runtime = createAlwaysOnRuntime({pilotHome: home, projectKey, config, skipToolCreation: true,
    now: () => new Date('2026-10-29T00:00:00Z'), logger: {info() {}, warn() {}}});
  let starts = 0, effects = 0;
  runtime.bindAgentGateway({async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; }});
  const originalStart = DiscoveryScheduler.prototype.start;
  DiscoveryScheduler.prototype.start = function () {
    starts++;
    const state = JSON.parse(fs.readFileSync(paths.stateFile));
    const cycles = JSON.parse(fs.readFileSync(paths.cycleIndexFile)).cycles;
    const plans = JSON.parse(fs.readFileSync(paths.planIndexFile)).plans;
    assert.equal(cycles.length, 1); assert.equal(state.activeWorkCycleId, cycles[0].id);
    assert.equal(state.currentWorkspace, undefined); assert.equal(state.todayRunCount, 4);
    assert.equal(cycles[0].createdByRunId, 'legacy-parent');
    assert.deepEqual(cycles[0].planIds, ['first', 'second']);
    for (const plan of plans.filter(plan => plan.id !== 'unrelated')) {
      assert.equal(plan.workCycleId, cycles[0].id); assert.equal(plan.workspace, undefined);
    }
    assert.deepEqual(plans.find(plan => plan.id === 'unrelated'), {id: 'unrelated', status: 'ready', marker: 'retain'});
    return originalStart.call(this);
  };
  try { await runtime.start(); } finally { await runtime.stop(); DiscoveryScheduler.prototype.start = originalStart; }
  const after = [paths.stateFile, paths.cycleIndexFile, paths.planIndexFile].map(capture);
  assert.equal(effects, 0); assert.equal(starts, 1);
  if (mode === 'noop') assert.deepEqual(after, before);
  fs.writeFileSync(output, JSON.stringify({pid: process.pid, mode, starts, effects, before, after,
    state: JSON.parse(fs.readFileSync(paths.stateFile)), cycles: JSON.parse(fs.readFileSync(paths.cycleIndexFile)).cycles,
    plans: JSON.parse(fs.readFileSync(paths.planIndexFile)).plans}));
}
process.disconnect();
