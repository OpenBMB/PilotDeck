import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

const mode = process.env.W5_AO_FENCE_WORKER;
const now = new Date('2026-10-26T00:00:00Z');
function service(home: string, effects: string[], cleanup: () => Promise<void> = async () => {}) {
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  return new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory() { return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent() { effects.push('queued'); }, async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No business apply'); }, async disposeWorkspace() { effects.push('cleanup'); await cleanup(); } },
    state: { async clearActiveWorkCycleId(root, expected) {
      assert.equal(root, projectKey); assert.equal(expected, 'cycle'); effects.push('clear');
      await new DiscoveryStateStore(paths).clearActiveWorkCycleId(now, expected);
    } } });
}

if (mode) {
  const home = process.env.W5_AO_FENCE_HOME!, effects: string[] = [];
  const waitRelease = async () => {
    const release = once(process, 'message'); process.send!({ phase: 'held', pid: process.pid }); await release;
  };
  if (mode !== 'archive-cleanup') {
    const original = WorkCycleStore.prototype.updateStatus;
    let first = true;
    WorkCycleStore.prototype.updateStatus = async function (...args) {
      if (first) { first = false; await waitRelease(); }
      return original.apply(this, args);
    };
  }
  const target = service(home, effects, mode === 'archive-cleanup' ? waitRelease : undefined);
  try {
    try {
      const result = mode.startsWith('archive') ? await target.archiveCycle('project', 'cycle')
        : await target.updateCycleExecution('project', 'cycle', { status: mode, executionToken: process.env.W5_AO_FENCE_TOKEN });
      process.send!({ phase: 'done', ok: true, result, effects });
    } catch (error) {
      process.send!({ phase: 'done', ok: false, code: (error as { code?: string }).code, effects });
    }
  } finally { process.disconnect!(); }
} else {
  async function fixture() {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-process-fence-')), projectKey = join(home, 'project');
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths), state = new DiscoveryStateStore(paths);
    await cycles.create({ runId: 'seed', strategy: 'snapshot-copy', cwd: join(home, 'workspace'), projectKey, metadata: {} }, 'seed', 'cycle', now);
    await cycles.addPlan('cycle', 'plan');
    await plans.upsert({ id: 'plan', title: 'Original', status: 'completed', createdAt: now.toISOString(), summary: '', rationale: '',
      dedupeKey: 'plan', sourceRunId: 'seed', planFilePath: 'plans/plan.md', workCycleId: 'cycle' });
    await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'cycle', todayRunCount: 4 });
    const effects: string[] = [];
    const snapshots = () => Promise.all([paths.cycleIndexFile, paths.planIndexFile, paths.stateFile].map(async file => ({
      bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs,
    })));
    return { home, paths, cycles, plans, state, effects, target: service(home, effects), snapshots };
  }
  function launch(home: string, workerMode: string, token?: string) {
    const env: NodeJS.ProcessEnv = { ...process.env, W5_AO_FENCE_HOME: home, W5_AO_FENCE_WORKER: workerMode, W5_AO_FENCE_TOKEN: token };
    delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
    const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    const messages: Array<{ phase: string; pid?: number; ok?: boolean; code?: string; effects?: string[] }> = [];
    let output = '';
    child.stdout!.on('data', bytes => { output += bytes; }); child.stderr!.on('data', bytes => { output += bytes; });
    child.on('message', value => messages.push(value as typeof messages[number]));
    const exited = once(child, 'exit');
    return { child, async phase(name: string) {
      for (let i = 0; i < 1000; i++) {
        const found = messages.find(value => value.phase === name); if (found) return found;
        if (child.exitCode !== null || child.signalCode !== null) throw new Error('Worker exited: ' + output);
        await delay(10);
      }
      throw new Error('Worker phase timeout: ' + name + '\n' + output);
    }, async finish() { assert.deepEqual(await exited, [0, null], output); }, async cleanup() {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      await exited; await writeFile(join(home, workerMode + '.log'), output);
    } };
  }

  for (const status of ['completed', 'failed']) test(`W5 separate AO ${status} callback loses CAS after original snapshot when a new attempt is admitted`, async t => {
    const f = await fixture(), first = await f.target.queueCycleApply('project', 'cycle');
    const worker = launch(f.home, status, first.executionToken);
    try {
      const held = await worker.phase('held'); assert.notEqual(held.pid, process.pid);
      await f.target.updateCycleExecution('project', 'cycle', { status: 'failed', executionToken: first.executionToken });
      const second = await f.target.queueCycleApply('project', 'cycle');
      assert.notEqual(second.executionToken, first.executionToken);
      const before = await f.snapshots();
      worker.child.send('release');
      const result = await worker.phase('done'); await worker.finish();
      assert.equal(result.ok, false); assert.equal(result.code, 'INVALID_STATE'); assert.deepEqual(result.effects, []);
      assert.deepEqual(await f.snapshots(), before);
      const cold = await new WorkCycleStore(f.paths).getRecord('cycle');
      assert.equal(cold?.status, 'applying'); assert.equal(cold?.executionToken, second.executionToken);
      assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('plan'))?.status, 'completed');
      assert.equal((await new DiscoveryStateStore(f.paths).read(now)).activeWorkCycleId, 'cycle');
      t.diagnostic(JSON.stringify({ status, childPid: held.pid, parentPid: process.pid, originalToken: first.executionToken,
        currentToken: second.executionToken, coldCurrentAttemptRetained: true, staleEffects: 0, sourceBytesAndNsMtimeUnchanged: true }));
    } finally { await worker.cleanup(); }
  });

  for (const order of ['archive-before-cas', 'archive-cleanup']) test(`W5 separate AO queue and ${order} cannot erase a competing admitted transition`, async t => {
    const f = await fixture(), worker = launch(f.home, order);
    try {
      const held = await worker.phase('held'); assert.notEqual(held.pid, process.pid);
      if (order === 'archive-before-cas') {
        const queued = await f.target.queueCycleApply('project', 'cycle'), before = await f.snapshots();
        worker.child.send('release'); const result = await worker.phase('done'); await worker.finish();
        assert.equal(result.ok, false); assert.equal(result.code, 'INVALID_STATE'); assert.deepEqual(result.effects, []);
        assert.deepEqual(await f.snapshots(), before);
        assert.equal((await new WorkCycleStore(f.paths).getRecord('cycle'))?.executionToken, queued.executionToken);
      } else {
        assert.equal((await f.cycles.getRecord('cycle'))?.status, 'archived');
        const before = await f.snapshots();
        await assert.rejects(f.target.queueCycleApply('project', 'cycle'), error => (error as { code?: string }).code === 'INVALID_STATE');
        assert.deepEqual(await f.snapshots(), before); assert.deepEqual(f.effects, []);
        worker.child.send('release'); const result = await worker.phase('done'); await worker.finish();
        assert.equal(result.ok, true); assert.deepEqual(result.effects, ['cleanup', 'clear']);
        assert.equal((await new WorkCycleStore(f.paths).getRecord('cycle'))?.status, 'archived');
        assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('plan'))?.status, 'archived');
        assert.equal((await new DiscoveryStateStore(f.paths).read(now)).activeWorkCycleId, undefined);
      }
      t.diagnostic(JSON.stringify({ order, childPid: held.pid, parentPid: process.pid, physicalBusinessApply: 0, nativeConditionalWrite: true }));
    } finally { await worker.cleanup(); }
  });
}
