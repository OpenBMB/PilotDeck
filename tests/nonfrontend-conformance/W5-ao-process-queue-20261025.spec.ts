import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

const worker = process.env.W5_AO_QUEUE_WORKER;
if (worker) {
  const home = process.env.W5_AO_QUEUE_HOME!, projectKey = process.env.W5_AO_QUEUE_PROJECT!;
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const originalRead = WorkCycleStore.prototype.readIndex;
  let reads = 0;
  WorkCycleStore.prototype.readIndex = async function () {
    const index = await originalRead.call(this);
    if (++reads === 1) {
      const release = once(process, 'message');
      process.send!({ phase: 'read', pid: process.pid, status: index.cycles[0].status });
      await release;
    }
    return index;
  };
  const events: Record<string, unknown>[] = [];
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory() { return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) { assert.equal(root, projectKey); events.push(event); },
      async appendRunLog() {}, async appendRunLogEvent() {}, formatLogLine() { return ''; } },
    workspace: { async applyWorktreeChanges() { assert.fail('No business apply'); },
      async disposeWorkspace() { assert.fail('No cleanup'); } } });
  try {
    const result = await service.queueCycleApply('project', 'cycle-1');
    process.send!({ phase: 'queued', pid: process.pid, result, events, reads });
  } finally { process.disconnect!(); }
} else {
  test('W5 two public service processes admit one native active cycle twice after shared initial reads', async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-process-queue-'));
    const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const now = new Date('2026-10-25T00:00:00Z');
    const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths), state = new DiscoveryStateStore(paths);
    await cycles.create({ runId: 'seed', strategy: 'snapshot-copy', cwd: join(home, 'workspace'), projectKey, metadata: {} }, 'seed', 'cycle-1', now);
    await cycles.addPlan('cycle-1', 'plan-1');
    await plans.upsert({ id: 'plan-1', title: 'Completed plan', createdAt: now.toISOString(), status: 'completed',
      summary: '', rationale: '', dedupeKey: 'seed', sourceRunId: 'seed', planFilePath: 'plans/plan-1.md', workCycleId: 'cycle-1' });
    await state.write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'cycle-1', todayRunCount: 3 });
    const snapshot = async (file: string) => ({ bytes: await readFile(file), mtime: (await stat(file)).mtimeMs });
    const preserved = await Promise.all([snapshot(paths.planIndexFile), snapshot(paths.stateFile)]);
    const launch = (name: string) => {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_AO_QUEUE_WORKER: name, W5_AO_QUEUE_HOME: home, W5_AO_QUEUE_PROJECT: projectKey };
      delete env.NODE_TEST_CONTEXT;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'],
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env });
      let output = '';
      child.stdout!.on('data', chunk => { output += chunk; }); child.stderr!.on('data', chunk => { output += chunk; });
      const exited = once(child, 'exit');
      const next = () => Promise.race([once(child, 'message').then(([message]) => message),
        exited.then(([code, signal]) => { throw new Error(`Queue worker exited early ${code}/${signal}: ${output}`); })]);
      return { child, exited, next, output: () => output, initial: next() };
    };
    const one = launch('first'), two = launch('second');
    try {
      const initial = await Promise.all([one.initial, two.initial]);
      assert.deepEqual(initial.map(message => [message.phase, message.status]), [['read', 'active'], ['read', 'active']]);
      assert.equal(new Set(initial.map(message => message.pid)).size, 2);
      const firstResult = one.next(); one.child.send('release'); const first = await firstResult;
      assert.equal(first.phase, 'queued'); assert.equal(first.result.cycle.status, 'applying');
      assert.equal((await cycles.getRecord('cycle-1'))?.status, 'applying');
      const secondResult = two.next(); two.child.send('release'); const second = await secondResult;
      assert.equal(second.phase, 'queued'); assert.equal(second.result.cycle.status, 'applying');
      assert.notEqual(first.result.executionToken, second.result.executionToken);
      for (const result of [first, second]) {
        assert.equal(result.reads, 2, 'Native mutation rereads applying but has no active-status CAS');
        assert.equal(result.events.length, 1);
        assert.equal(result.events[0].runId, result.result.executionToken);
        assert.equal(result.events[0].status, 'queued');
        assert.equal(result.events[0].sourceId, 'cycle-1');
      }
      for (const child of [one, two]) {
        const [code, signal] = await child.exited; assert.equal(code, 0, child.output()); assert.equal(signal, null);
      }
      assert.equal((await new WorkCycleStore(paths).readIndex()).cycles.length, 1);
      assert.equal((await new WorkCycleStore(paths).getRecord('cycle-1'))?.status, 'applying');
      assert.deepEqual(await Promise.all([snapshot(paths.planIndexFile), snapshot(paths.stateFile)]), preserved);
      t.diagnostic(JSON.stringify({ pids: initial.map(message => message.pid), initialStatuses: ['active', 'active'],
        acknowledgements: 2, distinctTokens: true, queuedEvents: 2, nativeCycles: 1, coldStatus: 'applying',
        physicalApplyCalls: 0, preservedPlanAndState: true }));
    } finally {
      for (const child of [one, two]) if (child.child.exitCode === null && child.child.signalCode === null) child.child.kill('SIGTERM');
      await Promise.allSettled([one.exited, two.exited]);
    }
  });
}
