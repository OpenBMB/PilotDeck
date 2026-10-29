import assert from 'node:assert/strict';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {defaultAlwaysOnConfig} from '../../src/always-on/config/parseAlwaysOnConfig.js';
import {createAlwaysOnRuntime} from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import {DiscoveryScheduler} from '../../src/always-on/runtime/DiscoveryScheduler.js';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';

const capture = file => ({bytes: fs.readFileSync(file).toString('base64'),
  mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)});

for (const mode of ['state', 'plan']) {
  test(`W5 native AO startup ${mode} write refusal preserves partial migration and explicit reopen completes it`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `ao-startup-write-${mode}-`));
    const projectKey = path.join(home, 'project'), workspace = path.join(home, 'workspace');
    fs.mkdirSync(projectKey); fs.mkdirSync(workspace);
    fs.writeFileSync(path.join(workspace, 'original.txt'), 'Original workspace');
    const paths = resolveAlwaysOnPaths({pilotHome: home, projectKey});
    fs.mkdirSync(path.dirname(paths.planIndexFile), {recursive: true});
    const handle = {runId: 'legacy-parent', cwd: workspace, strategy: 'snapshot-copy', metadata: {original: true}};
    fs.writeFileSync(paths.stateFile, JSON.stringify({schemaVersion: 1, todayKey: '2026-10-29',
      todayRunCount: 4, consecutiveFailures: 0, currentWorkspace: handle, marker: 'original-state'}));
    fs.writeFileSync(paths.planIndexFile, JSON.stringify({schemaVersion: 1, plans: [
      {id: 'original-plan', status: 'ready', workspace: handle, marker: 'original-plan'},
      {id: 'unrelated', status: 'ready', marker: 'unrelated'},
    ]}));
    const config = defaultAlwaysOnConfig();
    config.trigger.tickIntervalMinutes = 60;
    config.projects = {[projectKey]: {enabled: true}};
    let effects = 0, starts = 0, failures = 0;
    const createRuntime = () => {
      const runtime = createAlwaysOnRuntime({pilotHome: home, projectKey, config, skipToolCreation: true,
        now: () => new Date('2026-10-29T00:00:00Z'), logger: {info() {}, warn() {}}});
      runtime.bindAgentGateway({async *submitTurn() { effects++; },
        async abortTurn() { effects++; }, async closeSession() { effects++; }});
      return runtime;
    };
    const writeFile = fs.promises.writeFile, schedulerStart = DiscoveryScheduler.prototype.start;
    const target = mode === 'state' ? paths.stateFile : paths.planIndexFile;
    const before = {target: capture(target), workspace: capture(path.join(workspace, 'original.txt'))};
    const observations = {mode, before};
    let runtime = createRuntime();
    DiscoveryScheduler.prototype.start = function () {
      starts++;
      return schedulerStart.call(this);
    };
    fs.promises.writeFile = async (file, ...args) => {
      if (String(file) === target) {
        failures++;
        throw Object.assign(new Error(`Persistent ${mode} write refused`), {code: 'EIO'});
      }
      return writeFile(file, ...args);
    };
    syncBuiltinESMExports();
    try {
      await runtime.start();
      const state = JSON.parse(fs.readFileSync(paths.stateFile));
      const plans = JSON.parse(fs.readFileSync(paths.planIndexFile)).plans;
      const cycles = JSON.parse(fs.readFileSync(paths.cycleIndexFile)).cycles;
      observations.partial = {state, plans, cycles, failures, starts, effects, target: capture(target)};
      fs.writeFileSync(path.join(home, 'observations.json'), JSON.stringify(observations, null, 2));
      assert.equal(failures, 1);
      assert.equal(starts, 1, 'Current best-effort linkage policy permits scheduler startup');
      assert.equal(effects, 0);
      assert.equal(cycles.length, 1);
      assert.equal(cycles[0].createdByRunId, 'legacy-parent');
      assert.deepEqual(cycles[0].workspace.metadata, {original: true});
      assert.deepEqual(capture(target), before.target);
      assert.equal(state.marker, 'original-state');
      assert.equal(plans[0].marker, 'original-plan');
      assert.deepEqual(plans[1], {id: 'unrelated', status: 'ready', marker: 'unrelated'});
      if (mode === 'state') {
        assert.equal(state.activeWorkCycleId, undefined);
        assert.deepEqual(state.currentWorkspace, handle);
        assert.equal(plans[0].workCycleId, cycles[0].id);
      } else {
        assert.equal(state.activeWorkCycleId, cycles[0].id);
        assert.equal(state.currentWorkspace, undefined);
        assert.equal(plans[0].workCycleId, undefined);
        assert.deepEqual(plans[0].workspace, handle);
      }
      await runtime.start();
      assert.equal(failures, 1, 'Idempotent start does not retry linkage in an already-started runtime');
      assert.equal(starts, 1);
      await runtime.stop();
      fs.promises.writeFile = writeFile;
      syncBuiltinESMExports();
      const cycleBefore = capture(paths.cycleIndexFile);
      runtime = createRuntime();
      await runtime.start();
      const repairedState = JSON.parse(fs.readFileSync(paths.stateFile));
      const repairedPlans = JSON.parse(fs.readFileSync(paths.planIndexFile)).plans;
      assert.equal(starts, 2);
      assert.equal(repairedState.activeWorkCycleId, cycles[0].id);
      assert.equal(repairedState.currentWorkspace, undefined);
      assert.equal(repairedPlans[0].workCycleId, cycles[0].id);
      assert.equal(repairedPlans[0].workspace, undefined);
      assert.equal(repairedPlans[0].marker, 'original-plan');
      assert.deepEqual(capture(paths.cycleIndexFile), cycleBefore);
      assert.deepEqual(capture(path.join(workspace, 'original.txt')), before.workspace);
      assert.equal(effects, 0);
      observations.reopened = {state: repairedState, plans: repairedPlans, starts, effects,
        cycleBefore, cycleAfter: capture(paths.cycleIndexFile)};
      fs.writeFileSync(path.join(home, 'observations.json'), JSON.stringify(observations, null, 2));
    } finally {
      fs.promises.writeFile = writeFile;
      syncBuiltinESMExports();
      await runtime.stop();
      DiscoveryScheduler.prototype.start = schedulerStart;
    }
  });
}
