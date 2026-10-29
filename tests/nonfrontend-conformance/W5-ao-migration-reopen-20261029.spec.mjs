import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fork} from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import test from 'node:test';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';
import {WorkCycleStore} from '../../src/always-on/storage/WorkCycleStore.js';

function fixture(mode) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `ao-reopen-${mode}-`));
  const projectKey = path.join(home, 'project'), workspace = path.join(home, 'workspace');
  fs.mkdirSync(projectKey); fs.mkdirSync(workspace); fs.writeFileSync(path.join(workspace, 'original.txt'), 'original workspace');
  const paths = resolveAlwaysOnPaths({pilotHome: home, projectKey});
  fs.mkdirSync(path.dirname(paths.planIndexFile), {recursive: true});
  const handle = {runId: 'legacy-parent', cwd: workspace, strategy: 'snapshot-copy', metadata: {original: true}};
  fs.writeFileSync(paths.stateFile, JSON.stringify({schemaVersion: 1, todayKey: '2026-10-29', todayRunCount: 4,
    consecutiveFailures: 0, currentWorkspace: handle, marker: 'retain'}));
  fs.writeFileSync(paths.planIndexFile, JSON.stringify({schemaVersion: 1, plans: [
    {id: 'first', status: 'ready', workspace: handle, marker: 'one'},
    {id: 'second', status: 'ready', workspace: handle, marker: 'two'},
    {id: 'unrelated', status: 'ready', marker: 'retain'},
  ]}));
  return {home, paths, workspace};
}
const capture = file => ({bytes: fs.readFileSync(file).toString('base64'),
  mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)});

function worker(mode, home) {
  const output = path.join(home, `${mode}-observation.json`);
  const child = fork('tests/nonfrontend-conformance/W5-ao-migration-reopen-20261029-worker.mjs', [mode, home, output],
    {execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc']});
  let stdout = '', stderr = '';
  child.stdout.on('data', bytes => { stdout += bytes; }); child.stderr.on('data', bytes => { stderr += bytes; });
  const blocked = new Promise(resolve => child.on('message', message => { if (message.type === 'blocked') resolve(message); }));
  let settled = false;
  const done = new Promise((resolve, reject) => {
    child.once('error', reject); child.once('close', (code, signal) => {
      settled = true;
      fs.writeFileSync(path.join(home, `${mode}-stdout.log`), stdout);
      fs.writeFileSync(path.join(home, `${mode}-stderr.log`), stderr);
      if (code !== 0 || signal) reject(new Error(`worker ${mode}: ${code}/${signal}: ${stdout}${stderr}`));
      else resolve(JSON.parse(fs.readFileSync(output)));
    });
  });
  return {child, blocked, done, settled: () => settled};
}

for (const mode of ['state', 'second-plan']) {
  test(`W5 native AO ${mode} partial migration reopens in a new process with one original cycle`, async () => {
    const f = fixture(mode), originalWrite = fs.promises.writeFile;
    const before = {state: capture(f.paths.stateFile), plan: capture(f.paths.planIndexFile),
      workspace: capture(path.join(f.workspace, 'original.txt'))};
    let failures = 0, planWrites = 0;
    fs.promises.writeFile = async (file, ...args) => {
      if (String(file) === f.paths.planIndexFile) planWrites++;
      if ((mode === 'state' && String(file) === f.paths.stateFile)
        || (mode === 'second-plan' && String(file) === f.paths.planIndexFile && planWrites === 2)) {
        failures++; throw Object.assign(new Error(`injected ${mode} EIO`), {code: 'EIO'});
      }
      return originalWrite(file, ...args);
    };
    syncBuiltinESMExports();
    let cycle;
    try { cycle = await new WorkCycleStore(f.paths).migrateFromLegacy(); }
    finally { fs.promises.writeFile = originalWrite; syncBuiltinESMExports(); }
    assert.equal(failures, 1); assert.ok(cycle); assert.deepEqual(cycle.planIds, ['first', 'second']);
    const partial = {state: JSON.parse(fs.readFileSync(f.paths.stateFile)),
      plans: JSON.parse(fs.readFileSync(f.paths.planIndexFile)).plans};
    if (mode === 'state') {
      assert.deepEqual(capture(f.paths.stateFile), before.state);
      assert.ok(partial.plans.filter(plan => plan.id !== 'unrelated').every(plan => plan.workCycleId === cycle.id));
    } else {
      assert.equal(partial.state.activeWorkCycleId, cycle.id);
      assert.equal(partial.plans[0].workCycleId, cycle.id); assert.equal(partial.plans[1].workCycleId, undefined);
      assert.ok(partial.plans[1].workspace);
    }
    const cycleBefore = capture(f.paths.cycleIndexFile), planBefore = capture(f.paths.planIndexFile);
    const resumed = await worker('resume', f.home).done;
    assert.notEqual(resumed.pid, process.pid); assert.equal(resumed.cycles[0].id, cycle.id);
    assert.deepEqual(capture(f.paths.cycleIndexFile), cycleBefore);
    if (mode === 'state') assert.deepEqual(capture(f.paths.planIndexFile), planBefore);
    assert.equal(resumed.state.marker, 'retain'); assert.equal(resumed.plans[0].marker, 'one');
    assert.equal(resumed.plans[1].marker, 'two');
    const reopened = await worker('noop', f.home).done;
    assert.notEqual(reopened.pid, resumed.pid);
    assert.deepEqual(capture(path.join(f.workspace, 'original.txt')), before.workspace);
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({mode, parentPid: process.pid,
      failures, planWrites, before, partial, cycle, resumed, reopened}));
  });
}

test('W5 native AO migration project lock queues another process state writer without losing its acknowledgment', async () => {
  const f = fixture('writer-lock'), originalWrite = fs.promises.writeFile;
  let release, entered;
  const held = new Promise(resolve => { release = resolve; });
  const admitted = new Promise(resolve => { entered = resolve; });
  fs.promises.writeFile = async (file, ...args) => {
    if (String(file) === f.paths.stateFile) { entered(); await held; }
    return originalWrite(file, ...args);
  };
  syncBuiltinESMExports();
  const migration = new WorkCycleStore(f.paths).migrateFromLegacy();
  let concurrent;
  try {
    await admitted; concurrent = worker('writer', f.home); const blocked = await concurrent.blocked;
    const checkpoint = {settled: concurrent.settled(), state: JSON.parse(fs.readFileSync(f.paths.stateFile)),
      cycle: JSON.parse(fs.readFileSync(f.paths.cycleIndexFile)).cycles[0], blocked};
    assert.equal(checkpoint.settled, false); assert.equal(checkpoint.state.todayRunCount, 4);
    release(); const cycle = await migration; const observed = await concurrent.done;
    assert.equal(observed.state.todayRunCount, 5); assert.equal(observed.state.lastRunId, 'concurrent-parent');
    assert.equal(observed.state.activeWorkCycleId, cycle.id); assert.equal(observed.state.currentWorkspace, undefined);
    assert.notEqual(observed.pid, process.pid);
    assert.ok(JSON.parse(fs.readFileSync(f.paths.planIndexFile)).plans.filter(plan => plan.id !== 'unrelated')
      .every(plan => plan.workCycleId === cycle.id));
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({parentPid: process.pid, checkpoint, observed, cycle}));
  } finally {
    release(); await Promise.allSettled([migration, concurrent?.done]);
    fs.promises.writeFile = originalWrite; syncBuiltinESMExports();
  }
});
