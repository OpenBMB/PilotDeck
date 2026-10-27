import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { SubsystemUpdate } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const turn = () => new Promise<void>(resolve => setImmediate(resolve));

test('W5 2750 native Cron reload unpublishes old control and waits original abort turn and close before publishing replacement', async () => {
  const home = await mkdtemp(join(root!, 'automation-active-cron-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const cron = defaultCronConfig(), alwaysOn = { ...defaultAlwaysOnConfig(), projects: { [projectKey]: { enabled: true } } };
  const updates: SubsystemUpdate[] = [], submitted: { runId?: string; sessionKey: string }[] = [], aborts: unknown[] = [], closes: string[] = [];
  const entered = deferred(), release = deferred(), abortEntered = deferred(), abortRelease = deferred(), closeEntered = deferred(), closeRelease = deferred();
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron, alwaysOn }, cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  bundle.attach({ updateSubsystems: update => { updates.push(update); }, agentGateway: {
    async *submitTurn(input) { submitted.push(input); entered.resolve(); await release.promise;
      yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' }; },
    async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; },
    async closeSession(input) { closes.push(input.sessionKey); closeEntered.resolve(); await closeRelease.promise; },
  } });
  let reloading: Promise<unknown> | undefined;
  try {
    await bundle.start(); const first = updates.at(-1)!; assert.ok(first.cron); assert.ok(first.alwaysOnControl);
    const { task } = await first.cron.createTask({ projectKey, sessionKey: 'origin', channelKey: 'local', message: 'held native Cron reload',
      schedule: { type: 'once', runAt: new Date(Date.now() + 50).toISOString() } });
    await entered.promise; assert.equal(submitted.length, 1);
    const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
    const running = await store.getTask(task.taskId); assert.equal(running?.status, 'running'); assert.equal(running?.lastRunId, submitted[0].runId);
    const before = updates.length; let settled = false;
    reloading = bundle.reload({ config: { cron: { ...cron, maxConcurrentRuns: 2 }, alwaysOn }, cronChanged: true, alwaysOnChanged: false }).then(value => { settled = true; return value; });
    await abortEntered.promise; await turn();
    assert.equal(settled, false); assert.equal(updates.length, before + 1);
    assert.equal(updates.at(-1)?.cron, undefined); assert.equal(updates.at(-1)?.alwaysOnControl, first.alwaysOnControl);
    await assert.rejects(first.cron.listTasks({ projectKey }), /draining/);
    assert.deepEqual(aborts, [{ sessionKey: task.sessionKey, runId: submitted[0].runId, reason: 'system:cron_shutdown' }]);
    abortRelease.resolve(); await turn(); assert.equal(settled, false); assert.deepEqual(await store.listRuns(), []);
    release.resolve(); await closeEntered.promise; await turn();
    assert.equal(settled, false); assert.equal(updates.length, before + 1);
    const nativeRuns = await store.listRuns(); assert.equal(nativeRuns.length, 1);
    assert.equal(nativeRuns[0].outcome, 'stopped'); assert.equal(nativeRuns[0].runId, submitted[0].runId);
    assert.equal(nativeRuns[0].taskId, task.taskId); assert.equal(nativeRuns[0].sessionKey, task.sessionKey);
    closeRelease.resolve(); assert.deepEqual(await reloading, { cron: true, alwaysOn: true });
    const next = updates.at(-1)!; assert.ok(next.cron); assert.notEqual(next.cron, first.cron); assert.equal(next.alwaysOnControl, first.alwaysOnControl);
    assert.deepEqual((await next.cron.listTasks({ projectKey, includeHistory: true })).recentRuns, nativeRuns);
    assert.deepEqual((await next.cron.listTasks({ projectKey })).tasks, []);
    assert.deepEqual(closes, [task.sessionKey]); assert.equal(submitted.length, 1);
  } finally { release.resolve(); abortRelease.resolve(); closeRelease.resolve(); await reloading; await bundle.stop(); }
});

test('W5 2750 native Always-On disable drains original rerun and report close before fallback with Cron owner and durable identity preserved', async () => {
  const home = await mkdtemp(join(root!, 'automation-active-ao-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey }), now = new Date();
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Native active reload');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local',
    rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const cron = defaultCronConfig(), alwaysOn = { ...defaultAlwaysOnConfig(), projects: { [projectKey]: { enabled: true } } };
  const updates: SubsystemUpdate[] = [], submitted: { runId?: string; sessionKey: string }[] = [], closes: string[] = [];
  const entered = deferred(), release = deferred(), closeEntered = deferred(), closeRelease = deferred();
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron, alwaysOn }, cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  bundle.attach({ updateSubsystems: update => { updates.push(update); }, agentGateway: {
    async *submitTurn(input) { submitted.push(input);
      if (input.sessionKey.startsWith('always-on/execute:')) { entered.resolve(); await release.promise; }
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() { assert.fail('Reload drains the admitted control without a new public abort'); },
    async closeSession(input) { closes.push(input.sessionKey);
      if (input.sessionKey.startsWith('always-on/report:')) { closeEntered.resolve(); await closeRelease.promise; } },
  } });
  let pending: Promise<unknown> | undefined, reloading: Promise<unknown> | undefined;
  try {
    await bundle.start(); const first = updates.at(-1)!; assert.ok(first.cron); assert.ok(first.alwaysOnControl);
    const rerun = first.alwaysOnControl.rerunPlan({ projectKey, planId: 'plan' }); pending = rerun;
    await entered.promise; assert.equal(submitted.length, 1);
    const before = updates.length; let settled = false;
    reloading = bundle.reload({ config: { cron, alwaysOn: { ...alwaysOn, projects: { [projectKey]: { enabled: false } } } }, cronChanged: false, alwaysOnChanged: true }).then(value => { settled = true; return value; });
    await turn(); assert.equal(settled, false); assert.equal(updates.length, before + 1);
    assert.equal(updates.at(-1)?.cron, first.cron); assert.notEqual(updates.at(-1)?.alwaysOnControl, first.alwaysOnControl);
    assert.equal((await first.alwaysOnControl.rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'not_ready');
    release.resolve(); await closeEntered.promise; await turn(); assert.equal(settled, false); assert.equal(updates.length, before + 1);
    assert.equal(submitted.length, 2); assert.match(submitted[0].runId!, /\.execute$/); assert.match(submitted[1].runId!, /\.report$/);
    closeRelease.resolve(); const result = await rerun; assert.equal(result.error, undefined);
    assert.deepEqual(await reloading, { cron: true, alwaysOn: false });
    const next = updates.at(-1)!; assert.equal(next.cron, first.cron); assert.ok(next.alwaysOnControl); assert.notEqual(next.alwaysOnControl, first.alwaysOnControl);
    const cold = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const plan = await cold.planStore.getRecord('plan'); assert.equal(plan?.status, 'completed_no_report'); assert.equal(plan?.workCycleId, 'cycle');
    const history = (await readFile(cold.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, result.runId); assert.equal(history[0].planId, 'plan');
    assert.equal(history[0].workCycleId, 'cycle'); assert.equal(history[0].outcome, 'executed');
    assert.deepEqual(submitted.map(input => input.runId), [result.runId + '.execute', result.runId + '.report']);
    assert.equal(closes.length, 2); assert.equal(new Set(closes).size, 2);
    const bytes = await readFile(cold.paths.runHistoryFile); await bundle.stop();
    assert.ok((await readFile(cold.paths.runHistoryFile)).equals(bytes)); assert.equal(submitted.length, 2);
  } finally { release.resolve(); closeRelease.resolve(); await pending; await reloading; await bundle.stop(); }
});
