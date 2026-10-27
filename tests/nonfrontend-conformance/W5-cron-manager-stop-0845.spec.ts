import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 0845 Cron manager shutdown refuses unscoped later-project mutation while the original first run drains', async () => {
  const home = await mkdtemp(join(root, 'cron-manager-stop-all-')); const projects = [join(home, 'one'), join(home, 'two')];
  let serial = 0, entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  const submits: string[] = [], closes: string[] = [];
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, now: () => now, uuid: () => `original-${++serial}` });
  manager.bindAgentGateway({ async *submitTurn(input) { submits.push(input.projectKey!); entered(); await gate;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
  const first = await manager.createTask({ projectKey: projects[0], message: 'First', schedule: { type: 'delay', amount: 1, unit: 'hour' } });
  const second = await manager.createTask({ projectKey: projects[1], message: 'Second', schedule: { type: 'delay', amount: 1, unit: 'hour' } });
  const paths = resolveCronPaths({ pilotHome: home, projectKey: projects[1] }); const before = await readFile(paths.tasksFile);
  const immediate = await manager.runTaskNow({ projectKey: projects[0], taskId: first.task.taskId });
  await manager.runTickOnce(projects[0]); await began;
  let lateError: unknown, deletion: unknown;
  try {
    const stopping = manager.stop(); assert.equal(manager.stop(), stopping); let settled = false; void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    try { deletion = await manager.deleteTask({ taskId: second.task.taskId }); } catch (error) { lateError = error; }
    release(); await stopping;
    assert.deepEqual(submits, [projects[0]]); assert.ok(closes.includes('cron:' + immediate.taskId));
  } finally { release(); await manager.stop(); }
  assert.ok(lateError instanceof Error && /draining/.test(lateError.message), `Late unscoped mutation returned ${JSON.stringify(deletion)}`);
  assert.ok((await readFile(paths.tasksFile)).equals(before));
  assert.equal((await new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey: projects[0] })).listRuns()).length, 1);
});

test('W5 0845 Cron manager seals both original project fires before awaiting either and drains every run', async () => {
  const home = await mkdtemp(join(root, 'cron-manager-both-drain-')); const projects = [join(home, 'one'), join(home, 'two')];
  let serial = 0, entered!: () => void; const both = new Promise<void>(resolve => { entered = resolve; });
  const releases: Array<() => void> = []; const aborts: string[] = [], submits: string[] = [], closes: string[] = [];
  const config = defaultCronConfig(); config.maxConcurrentRuns = 2;
  const manager = createCronManager({ config, pilotHome: home, now: () => now, uuid: () => `original-${++serial}` });
  manager.bindAgentGateway({ async *submitTurn(input) { const index = projects.indexOf(input.projectKey!); submits.push(input.projectKey!);
    await new Promise<void>(resolve => { releases[index] = resolve; if (releases.filter(Boolean).length === 2) entered(); });
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn(input) { aborts.push(input.runId!); }, async closeSession(input) { closes.push(input.sessionKey); } });
  const immediate: Array<{ taskId?: string }> = [];
  try {
    for (const projectKey of projects) {
      const original = await manager.createTask({ projectKey, message: 'Original', schedule: { type: 'delay', amount: 1, unit: 'hour' } });
      immediate.push(await manager.runTaskNow({ projectKey, taskId: original.task.taskId })); await manager.runTickOnce(projectKey);
    }
    await both; const stopping = manager.stop(); assert.equal(manager.stop(), stopping); assert.equal(aborts.length, 2);
    let settled = false; void stopping.then(() => { settled = true; });
    for (const action of [() => manager.runTaskNow({ taskId: immediate[1].taskId! }), () => manager.deleteTask({ taskId: immediate[1].taskId! }),
      () => manager.stopTask({ taskId: immediate[1].taskId! }), () => manager.runTickOnce(), () => manager.start()]) await assert.rejects(action(), /draining/);
    assert.throws(() => manager.bindAgentGateway({} as never), /draining/);
    releases[0](); await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
    releases[1](); await stopping; assert.deepEqual(submits, projects);
    for (const [index, projectKey] of projects.entries()) {
      const history = await new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })).listRuns();
      assert.equal(history.length, 1); assert.equal(history[0].taskId, immediate[index].taskId); assert.equal(history[0].outcome, 'completed');
      assert.ok(closes.includes('cron:' + immediate[index].taskId));
    }
  } finally { releases.forEach(release => release()); await manager.stop(); }
});

test('W5 0845 Cron manager waits every rejected project teardown and preserves original errors without repeat cleanup', async () => {
  const home = await mkdtemp(join(root, 'cron-manager-rejected-drain-')); const projects = [join(home, 'one'), join(home, 'two')];
  const stores = projects.map(projectKey => new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })));
  const errors = projects.map(projectKey => new Error('original teardown read refusal ' + projectKey));
  let entered!: () => void; const both = new Promise<void>(resolve => { entered = resolve; });
  const releases: Array<() => void> = []; const reads = [0, 0]; let draining = false;
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home, cronStorageProvider: {
    create({ projectKey }) { const index = projects.indexOf(projectKey); return { paths: resolveCronPaths({ pilotHome: home, projectKey }), taskStore: stores[index] }; },
    async migrateLegacy() {}, async listProjectKeys() { return projects; }, async recordProjectKey() {},
  } });
  manager.bindAgentGateway({ async *submitTurn() { assert.fail('No work admitted'); }, async abortTurn() {}, async closeSession() {} });
  for (const projectKey of projects) await manager.listTasks({ projectKey });
  stores.forEach((store, index) => { const original = store.listTasks.bind(store); store.listTasks = async () => {
    if (!draining) return original(); reads[index]++;
    await new Promise<void>(resolve => { releases[index] = resolve; if (releases.filter(Boolean).length === 2) entered(); }); throw errors[index];
  }; });
  draining = true; const stopping = manager.stop(); const observed = stopping.then(() => undefined, error => error);
  try {
    await both; assert.equal(manager.stop(), stopping); releases[0](); let settled = false; void observed.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false); releases[1]();
    const error = await observed; assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, errors);
    assert.equal(error.errors[0], errors[0]); assert.equal(error.errors[1], errors[1]);
    assert.equal(manager.stop(), stopping); assert.equal(await manager.stop().catch(error => error), error); assert.deepEqual(reads, [1, 1]);
  } finally { releases.forEach(release => release()); await observed; }
});
