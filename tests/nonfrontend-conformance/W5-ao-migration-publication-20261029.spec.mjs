import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fork} from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import test from 'node:test';
import {defaultAlwaysOnConfig} from '../../src/always-on/config/parseAlwaysOnConfig.js';
import {createAlwaysOnRuntime} from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import {DiscoveryScheduler} from '../../src/always-on/runtime/DiscoveryScheduler.js';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';
import {DiscoveryStateStore} from '../../src/always-on/storage/DiscoveryStateStore.js';
import {DiscoveryPlanStore} from '../../src/always-on/storage/DiscoveryPlanStore.js';
import {WorkCycleStore} from '../../src/always-on/storage/WorkCycleStore.js';

const capture = file => ({bytes: fs.readFileSync(file).toString('base64'),
  mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)});
const now = new Date('2026-10-29T00:00:00Z');

function fixture(mode) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `ao-publication-${mode}-`));
  const projectKey = path.join(home, 'project'), workspace = path.join(home, 'workspace');
  fs.mkdirSync(projectKey); fs.mkdirSync(workspace);
  fs.writeFileSync(path.join(workspace, 'original.txt'), 'original workspace');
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
  const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 60;
  config.projects = {[projectKey]: {enabled: true}};
  const runtime = createAlwaysOnRuntime({pilotHome: home, projectKey, config, skipToolCreation: true,
    now: () => now, logger: {info() {}, warn() {}}});
  let effects = 0;
  runtime.bindAgentGateway({async *submitTurn() { effects++; }, async abortTurn() { effects++; },
    async closeSession() { effects++; }});
  return {home, paths, runtime, workspace, effects: () => effects,
    journal: path.join(paths.projectDir, 'legacy-workspace-migration.json')};
}

async function reopen(mode, home) {
  const output = path.join(home, `${mode}-observation.json`);
  const child = fork('tests/nonfrontend-conformance/W5-ao-migration-reopen-20261029-worker.mjs', [mode, home, output],
    {execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc']});
  let stdout = '', stderr = '';
  child.stdout.on('data', bytes => { stdout += bytes; }); child.stderr.on('data', bytes => { stderr += bytes; });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => {
      fs.writeFileSync(path.join(home, `${mode}-stdout.log`), stdout);
      fs.writeFileSync(path.join(home, `${mode}-stderr.log`), stderr);
      if (code !== 0 || signal) reject(new Error(`${mode}: ${code}/${signal}: ${stdout}${stderr}`));
      else resolve();
    });
  });
  return JSON.parse(fs.readFileSync(output));
}

for (const mode of ['state', 'plans', 'commit', 'conflict', 'prepare', 'corrupt']) {
  test(`W5 AO migration ${mode} refuses incomplete publication and retains recoverable original history`, async () => {
    const f = fixture(mode);
    const original = {state: fs.readFileSync(f.paths.stateFile, 'utf8'), plans: fs.readFileSync(f.paths.planIndexFile, 'utf8')};
    const workspaceBefore = capture(path.join(f.workspace, 'original.txt'));
    const rename = fs.promises.rename, schedulerStart = DiscoveryScheduler.prototype.start;
    let failures = 0, starts = 0, journalRenames = 0;
    DiscoveryScheduler.prototype.start = function () { starts++; return schedulerStart.call(this); };
    fs.promises.rename = async (source, target) => {
      if (String(target) === f.journal) journalRenames++;
      if (((mode === 'state' || mode === 'conflict' || mode === 'corrupt') && String(target) === f.paths.stateFile)
        || (mode === 'plans' && String(target) === f.paths.planIndexFile)
        || (mode === 'prepare' && String(target) === f.journal)
        || (mode === 'commit' && String(target) === f.journal && journalRenames > 1)) {
        failures++;
        throw Object.assign(new Error(`Persistent ${mode} publication refused`), {code: 'EIO'});
      }
      return rename(source, target);
    };
    syncBuiltinESMExports();
    const observations = {mode, original, workspaceBefore};
    try {
      await assert.rejects(f.runtime.start(), /publication refused/);
      assert.equal(starts, 0); assert.equal(f.effects(), 0); assert.equal(failures, 1);
      if (mode === 'prepare') {
        assert.equal(fs.existsSync(f.journal), false);
        assert.equal(fs.existsSync(f.paths.cycleIndexFile), false);
        assert.equal(fs.readFileSync(f.paths.stateFile, 'utf8'), original.state);
        assert.equal(fs.readFileSync(f.paths.planIndexFile, 'utf8'), original.plans);
        assert.equal((await new DiscoveryStateStore(f.paths).read(now)).todayRunCount, 4);
        assert.equal((await new DiscoveryPlanStore(f.paths).readIndex()).plans.length, 3);
        observations.prepareRefusedBeforeAnyRecordChange = true;
        return;
      }
      const pending = JSON.parse(fs.readFileSync(f.journal));
      assert.equal(pending.status, 'prepared');
      assert.equal(pending.files.state.before, original.state);
      assert.equal(pending.files.plans.before, original.plans);
      assert.equal(pending.files.cycles.before, null);
      observations.pending = pending;
      const stateStore = new DiscoveryStateStore(f.paths), planStore = new DiscoveryPlanStore(f.paths);
      const cycleStore = new WorkCycleStore(f.paths);
      for (const read of [() => stateStore.read(now), () => planStore.readIndex(), () => cycleStore.readIndex()]) {
        await assert.rejects(read(), /migration is incomplete/);
      }
      await assert.rejects(stateStore.markFireStarted('must-not-publish', now), /migration is incomplete/);
      await assert.rejects(planStore.updateStatus('first', {status: 'archived'}), /migration is incomplete/);
      await assert.rejects(cycleStore.addPlan(pending.cycleId, 'must-not-publish'), /migration is incomplete/);
      observations.blockedReads = 3; observations.blockedWrites = 3;
      const beforeRetry = capture(f.journal);
      await assert.rejects(f.runtime.start(), /publication refused/);
      assert.equal(starts, 0); assert.equal(failures, 2);
      assert.deepEqual(capture(f.journal), beforeRetry);
      await f.runtime.stop();
      fs.promises.rename = rename; syncBuiltinESMExports();
      if (mode === 'corrupt') {
        pending.files.state.after = JSON.stringify({schemaVersion: 1, activeWorkCycleId: 'wrong-cycle'});
        fs.writeFileSync(f.journal, JSON.stringify(pending));
        const before = [f.paths.stateFile, f.paths.planIndexFile, f.paths.cycleIndexFile, f.journal].map(capture);
        await assert.rejects(cycleStore.migrateFromLegacy(), /target state linkage/);
        await assert.rejects(stateStore.read(now), /target state linkage/);
        assert.deepEqual([f.paths.stateFile, f.paths.planIndexFile, f.paths.cycleIndexFile, f.journal].map(capture), before);
        observations.corruptHistoryRefusedWithoutWrites = true;
      } else if (mode === 'conflict') {
        fs.writeFileSync(f.paths.stateFile, original.state + '\n');
        const before = [f.paths.stateFile, f.paths.planIndexFile, f.paths.cycleIndexFile, f.journal].map(capture);
        await assert.rejects(cycleStore.migrateFromLegacy(), /changed outside the prepared publication/);
        assert.deepEqual([f.paths.stateFile, f.paths.planIndexFile, f.paths.cycleIndexFile, f.journal].map(capture), before);
        observations.conflictRefusedWithoutWrites = true;
      } else {
        const resumed = await reopen('resume', f.home);
        assert.notEqual(resumed.pid, process.pid);
        assert.equal(resumed.cycles[0].id, pending.cycleId);
        const committed = JSON.parse(fs.readFileSync(f.journal));
        assert.deepEqual(committed, {...pending, status: 'committed'});
        const journalBefore = capture(f.journal);
        const noop = await reopen('noop', f.home);
        assert.notEqual(noop.pid, resumed.pid);
        assert.deepEqual(capture(f.journal), journalBefore);
        observations.resumed = resumed; observations.noop = noop;
        observations.committed = committed;
      }
      assert.deepEqual(capture(path.join(f.workspace, 'original.txt')), workspaceBefore);
      assert.equal(f.effects(), 0);
      observations.starts = starts; observations.failures = failures; observations.effects = f.effects();
    } finally {
      fs.promises.rename = rename; syncBuiltinESMExports();
      await f.runtime.stop(); DiscoveryScheduler.prototype.start = schedulerStart;
      fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify(observations, null, 2));
    }
  });
}

test('W5 AO read spanning migration publication refuses a stale record', async () => {
  const f = fixture('read-race'), originalRead = fs.promises.readFile;
  let releaseRead, signalRead;
  const blocked = new Promise(resolve => { signalRead = resolve; });
  const release = new Promise(resolve => { releaseRead = resolve; });
  let intercepted = false;
  fs.promises.readFile = async (file, ...args) => {
    const bytes = await originalRead(file, ...args);
    if (!intercepted && String(file) === f.paths.stateFile) {
      intercepted = true; signalRead(); await release;
    }
    return bytes;
  };
  syncBuiltinESMExports();
  const reading = new DiscoveryStateStore(f.paths).read(now);
  // Attach the expected rejection before releasing the delayed read.
  const refused = assert.rejects(reading, /migration changed during read/);
  try {
    await blocked;
    const cycle = await new WorkCycleStore(f.paths).migrateFromLegacy();
    releaseRead(); await refused;
    assert.equal((await new DiscoveryStateStore(f.paths).read(now)).activeWorkCycleId, cycle.id);
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({staleReadRefused: true, cycleId: cycle.id}));
  } finally {
    releaseRead(); fs.promises.readFile = originalRead; syncBuiltinESMExports(); await f.runtime.stop();
  }
});

test('W5 AO killed migration writer recovers the same cycle in a fresh process', async () => {
  const f = fixture('killed-writer');
  const stateBefore = fs.readFileSync(f.paths.stateFile, 'utf8');
  const plansBefore = fs.readFileSync(f.paths.planIndexFile, 'utf8');
  const child = fork('tests/nonfrontend-conformance/W5-ao-migration-publication-20261029-worker.mjs', [f.home],
    {execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc']});
  let stderr = '';
  child.stderr.on('data', bytes => { stderr += bytes; });
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject); child.once('close', (code, signal) => resolve({code, signal}));
  });
  const blocked = new Promise((resolve, reject) => {
    child.on('message', message => { if (message.type === 'state-published') resolve(message); });
    child.once('close', () => reject(new Error(`writer exited before barrier: ${stderr}`)));
  });
  try {
    const barrier = await blocked;
    assert.notEqual(barrier.pid, process.pid);
    const pending = JSON.parse(fs.readFileSync(f.journal));
    await assert.rejects(new DiscoveryPlanStore(f.paths).readIndex(), /migration is incomplete/);
    child.kill('SIGKILL');
    assert.deepEqual(await exit, {code: null, signal: 'SIGKILL'});
    const resumed = await reopen('resume', f.home);
    assert.notEqual(resumed.pid, barrier.pid);
    assert.equal(resumed.cycles[0].id, pending.cycleId);
    const committed = JSON.parse(fs.readFileSync(f.journal));
    assert.equal(committed.status, 'committed');
    assert.equal(committed.files.state.before, stateBefore);
    assert.equal(committed.files.plans.before, plansBefore);
    assert.equal(resumed.effects, 0);
    const noop = await reopen('noop', f.home);
    fs.writeFileSync(path.join(f.home, 'observations.json'), JSON.stringify({barrier, killed: await exit, resumed, noop, committed}));
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exit; await f.runtime.stop();
  }
});
