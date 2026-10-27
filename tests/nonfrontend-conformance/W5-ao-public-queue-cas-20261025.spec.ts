import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

const worker = process.env.W5_AO_PUBLIC_QUEUE_CAS_WORKER;
if (worker) {
  const home = process.env.W5_AO_PUBLIC_QUEUE_CAS_HOME!;
  const projectKey = process.env.W5_AO_PUBLIC_QUEUE_CAS_PROJECT!;
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const originalRead = WorkCycleStore.prototype.readIndex;
  let reads = 0;
  WorkCycleStore.prototype.readIndex = async function () {
    const index = await originalRead.call(this);
    if (++reads === 1) {
      const release = once(process, 'message');
      process.send!({ phase: 'read', pid: process.pid, status: index.cycles[0]?.status });
      await release;
    }
    return index;
  };
  const service = new DiscoveryPlanService({
    pilotHome: home,
    resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory() { return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } },
    activity: { isSessionActive: () => false },
    events: { async appendRunEvent() {}, async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No business apply'); }, async disposeWorkspace() { assert.fail('No cleanup'); } },
  });
  try {
    const result = await service.queueCycleApply('project', 'cycle-1');
    process.send!({ phase: 'queued', pid: process.pid, result, reads });
  } catch (error) {
    process.send!({ phase: 'rejected', pid: process.pid, code: (error as { code?: string }).code, message: String((error as Error).message), reads });
  } finally {
    process.disconnect!();
  }
} else {
  test('W5 public Always-On queue admits one cross-process authority and rejects the stale second writer', async t => {
    const artifactRoot = process.env.W5_ARTIFACT_ROOT;
    assert.ok(artifactRoot, 'W5_ARTIFACT_ROOT must point to isolated test storage');
    const home = await mkdtemp(join(artifactRoot, 'ao-public-queue-cas-'));
    const projectKey = join(home, 'project');
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const now = new Date('2026-10-25T00:00:00Z');
    const cycles = new WorkCycleStore(paths);
    const plans = new DiscoveryPlanStore(paths);
    await cycles.create({ runId: 'seed', strategy: 'snapshot-copy', cwd: join(home, 'workspace'), projectKey, metadata: {} }, 'seed', 'cycle-1', now);
    await cycles.addPlan('cycle-1', 'plan-1');
    await plans.upsert({ id: 'plan-1', title: 'Completed plan', createdAt: now.toISOString(), status: 'completed', summary: '', rationale: '', dedupeKey: 'seed', sourceRunId: 'seed', planFilePath: 'plans/plan-1.md', workCycleId: 'cycle-1' });
    await new DiscoveryStateStore(paths).write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'cycle-1', todayRunCount: 3 });

    function launch() {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_AO_PUBLIC_QUEUE_CAS_WORKER: '1', W5_AO_PUBLIC_QUEUE_CAS_HOME: home, W5_AO_PUBLIC_QUEUE_CAS_PROJECT: projectKey, TSX_DISABLE_CACHE: '1' };
      delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env });
      const messages: any[] = []; let output = '';
      child.stdout!.on('data', chunk => { output += chunk; }); child.stderr!.on('data', chunk => { output += chunk; }); child.on('message', message => messages.push(message));
      const exited = once(child, 'exit');
      async function phase(name: string) {
        for (let attempt = 0; attempt < 1200; attempt++) {
          const found = messages.find(message => message.phase === name); if (found) return found;
          if (child.exitCode !== null || child.signalCode !== null) throw new Error(`worker exited before ${name}: ${output}`);
          await delay(10);
        }
        throw new Error(`worker timed out at ${name}: ${output}`);
      }
      async function terminal() {
        for (let attempt = 0; attempt < 1200; attempt++) {
          const found = messages.find(message => message.phase === 'queued' || message.phase === 'rejected');
          if (found) return found;
          if (child.exitCode !== null || child.signalCode !== null) throw new Error(`worker exited before terminal: ${output}`);
          await delay(10);
        }
        throw new Error(`worker timed out at terminal: ${output}`);
      }
      return { child, phase, terminal, exited, output: () => output };
    }

    const one = launch(); const two = launch();
    try {
      const reads = await Promise.all([one.phase('read'), two.phase('read')]);
      assert.deepEqual(reads.map(item => item.status), ['active', 'active']);
      one.child.send('release'); two.child.send('release');
      const outcomes = await Promise.all([one.terminal(), two.terminal()]);
      assert.equal(outcomes.filter(item => item.phase === 'queued').length, 1);
      assert.equal(outcomes.filter(item => item.phase === 'rejected').length, 1);
      assert.equal(outcomes.find(item => item.phase === 'rejected').code, 'INVALID_STATE');
      const [oneExit, twoExit] = await Promise.all([one.exited, two.exited]);
      assert.equal(oneExit[0], 0, one.output()); assert.equal(twoExit[0], 0, two.output());
      assert.equal((await cycles.getRecord('cycle-1'))?.status, 'applying');
      t.diagnostic(JSON.stringify({ pids: reads.map(item => item.pid), accepted: 1, rejected: 1, rejectionCode: 'INVALID_STATE', coldStatus: 'applying' }));
    } finally {
      for (const child of [one, two]) if (child.child.exitCode === null && child.child.signalCode === null) child.child.kill('SIGTERM');
      await Promise.allSettled([one.exited, two.exited]);
    }
  });
}
