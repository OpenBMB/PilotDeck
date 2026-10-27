import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { SubsystemUpdate } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 2850 native Always-On partial two-project startup refusal drains every candidate project and restores original config and plan', async () => {
  const home: string = await mkdtemp(join(root!, 'automation-ao-restore-')), firstProject = join(home, 'first'), secondProject = join(home, 'second');
  await mkdir(firstProject); await mkdir(secondProject);
  const native = createNativeAlwaysOnProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey: firstProject }), now = new Date();
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey: firstProject, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original multi-project restore plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local', rationale: 'Local',
    dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const beforePlan = await readFile(storage.paths.planIndexFile), beforeState = await readFile(storage.paths.stateFile);
  const entered = deferred(), release = deferred(), original = new Error('original second project startup read refusal');
  const generations = new Map<string, number>(), reads: { project: string; generation: number }[] = [];
  const provider = { create(input: Parameters<typeof native.create>[0]) {
    const selected = native.create(input), generation = (generations.get(input.projectKey) ?? 0) + 1; generations.set(input.projectKey, generation);
    const read = selected.stateStore.read.bind(selected.stateStore);
    selected.stateStore.read = async clock => {
      reads.push({ project: input.projectKey, generation });
      if (input.projectKey === secondProject) { entered.resolve(); await release.promise; throw original; }
      return read(clock);
    };
    return selected;
  } };
  const alwaysOn = { ...defaultAlwaysOnConfig(), projects: { [firstProject]: { enabled: true } } }, cron = defaultCronConfig();
  const managers: ReturnType<typeof createAlwaysOnManager>[] = [], updates: SubsystemUpdate[] = [], submits: string[] = [], closes: string[] = [];
  const overrides = new SessionConfigOverrides();
  const bundle: ProjectAutomationBundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron, alwaysOn }, alwaysOnStorageProvider: provider,
    sessionOverrides: overrides, cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} },
    createAlwaysOnManager: options => { const manager = createAlwaysOnManager(options); managers.push(manager); return manager; } });
  bundle.attach({ updateSubsystems: update => { updates.push(update); }, agentGateway: {
    async *submitTurn(input) { submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() { assert.fail('No active turn during replacement startup'); }, async closeSession(input) { closes.push(input.sessionKey); },
  } });
  let observed: Promise<unknown> | undefined;
  try {
    await bundle.start(); const first = updates.at(-1)!; assert.ok(first.cron); assert.ok(first.alwaysOnControl);
    const count = updates.length; let settled = false;
    observed = bundle.reload({ config: { cron, alwaysOn: { ...alwaysOn, projects: { ...alwaysOn.projects, [secondProject]: { enabled: true } } } },
      cronChanged: false, alwaysOnChanged: true }).then(() => { settled = true; assert.fail('Selected startup failure must remain visible'); }, error => { settled = true; return error; });
    await entered.promise; await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false); assert.equal(managers.length, 2); assert.equal(updates.length, count + 1);
    assert.equal(updates.at(-1)?.cron, first.cron); assert.notEqual(updates.at(-1)?.alwaysOnControl, first.alwaysOnControl);
    assert.ok(reads.some(row => row.project === firstProject && row.generation === 2));
    assert.equal((await first.alwaysOnControl.rerunPlan({ projectKey: firstProject, planId: 'plan' })).error?.code, 'not_ready');
    release.resolve(); const failure: unknown = await observed; assert.ok(failure instanceof AggregateError);
    assert.match(failure.message, /previous generation was restored/); assert.deepEqual(failure.errors, [original]);
    assert.equal(managers.length, 3); assert.equal(generations.get(firstProject), 3); assert.equal(generations.get(secondProject), 1);
    for (const projectKey of [firstProject, secondProject]) {
      assert.equal((await managers[1].rerunPlan({ projectKey, planId: 'plan' })).error?.code, 'not_ready');
    }
    const next = updates.at(-1)!; assert.equal(next.cron, first.cron); assert.ok(next.alwaysOnControl); assert.equal(next.alwaysOnControl, managers[2]);
    assert.equal((await next.alwaysOnControl.rerunPlan({ projectKey: secondProject, planId: 'plan' })).error?.code, 'project_not_found');
    assert.ok((await readFile(storage.paths.planIndexFile)).equals(beforePlan)); assert.ok((await readFile(storage.paths.stateFile)).equals(beforeState));
    const result = await next.alwaysOnControl.rerunPlan({ projectKey: firstProject, planId: 'plan' }); assert.equal(result.error, undefined);
    assert.deepEqual(submits, [result.runId + '.execute', result.runId + '.report']); assert.equal(closes.length, 2);
    assert.ok(closes.every(sessionKey => overrides.get(sessionKey) === undefined));
    const cold = native.create({ pilotHome: home, projectKey: firstProject });
    const plan = await cold.planStore.getRecord('plan'); assert.equal(plan?.status, 'completed_no_report'); assert.equal(plan?.workCycleId, 'cycle');
    const history = (await readFile(cold.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, result.runId); assert.equal(history[0].planId, 'plan'); assert.equal(history[0].workCycleId, 'cycle');
    await bundle.stop();
  } finally { release.resolve(); await observed; await bundle.stop(); await Promise.all(managers.map(manager => manager.stop())); }
});
