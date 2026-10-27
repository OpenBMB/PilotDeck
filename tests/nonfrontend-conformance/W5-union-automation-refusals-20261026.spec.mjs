import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { ensureActiveWorkCycle, DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { CronFire } from '../../src/cron/runtime/CronFire.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const now = new Date('2026-10-26T00:00:00Z');
const base = process.env.W5_ARTIFACT_ROOT;
const failure = () => Object.assign(new Error('original selected persistence unconfirmed'), { code: 'RESULT_UNKNOWN' });

async function setup() {
  const home = await mkdtemp(join(base, 'ao-refuse-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original');
  await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const submits = [], closes = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'original', alwaysOnStorageProvider: { create: () => storage },
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) { submits.push(input.runId);
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async closeSession(input) { closes.push(input.sessionKey); }, async abortTurn() { assert.fail('No abort requested'); } });
  return { home, projectKey, storage, runtime, submits, closes };
}

test('ao-phase rejected advisory append drains once and exposes incomplete source without business dispatch', async () => {
  const records = [], original = failure(); let appends = 0;
  const fire = new DiscoveryFire({ projectKey: '/virtual', now: () => now, uuid: () => 'event',
    paths: { eventsFile: '/virtual/original-events' }, logger: { warn() {} },
    eventStore: { async appendEvent() { appends++; throw original; } },
    entityObservationSink: { emit(record) { records.push(record); } },
    gateway: { submitTurn() { assert.fail('Advisory append must not dispatch'); } } });
  fire.emitEvent('run', 'execution_completed');
  await fire.drainEvents(); await fire.drainEvents();
  assert.equal(appends, 1);
  const incomplete = records.filter(row => row.name === 'always-on.phase.source-incomplete');
  assert.equal(incomplete.length, 1); assert.equal(incomplete[0].data.completeness, 'incomplete');
});

test('ao-state rejected active-cycle selection retains original foreign state with no second preparation', async () => {
  const original = failure(); let prepares = 0, creates = 0, sets = 0;
  const state = { activeWorkCycleId: 'foreign-cycle', original: true };
  await assert.rejects(ensureActiveWorkCycle({ projectKey: '/virtual', runId: 'run', cycleId: 'cycle',
    planTitle: 'Original', state, now: () => now, fileExists: () => false,
    workspaceRegistry: { async prepare() { prepares++; return { handle: { cwd: '/virtual/workspace' } }; } },
    cycleStore: { async getRecord() { return undefined; }, async create() { creates++; return { id: 'cycle' }; } },
    stateStore: { async setActiveWorkCycleId(id) { sets++; assert.equal(id, 'cycle'); throw original; } },
  }), error => error === original);
  assert.deepEqual(state, { activeWorkCycleId: 'foreign-cycle', original: true });
  assert.deepEqual({ prepares, creates, sets }, { prepares: 1, creates: 1, sets: 1 });
});

test('ao-plan original executing claim refusal closes one session with zero execution or report sends', async () => {
  const f = await setup(), original = failure(); let claims = 0;
  const update = f.storage.planStore.updateStatus.bind(f.storage.planStore);
  f.storage.planStore.updateStatus = async (id, value) => {
    if (value.status === 'executing') { claims++; throw original; }
    return update(id, value);
  };
  try {
    await assert.rejects(f.runtime.rerunPlan({ projectKey: f.projectKey, planId: 'plan' }), error => error === original);
    assert.equal(claims, 1); assert.deepEqual(f.submits, []); assert.equal(f.closes.length, 1);
    assert.equal((await f.storage.planStore.getRecord('plan')).status, 'ready');
    assert.equal(existsSync(f.storage.paths.runHistoryFile), false);
  } finally { await f.runtime.stop(); }
});

for (const boundary of ['writeReport', 'appendHistory']) {
  test(`ao-report ${boundary} lost ACK preserves original bytes and never automatically resends effect`, async () => {
    const f = await setup(), original = failure(); let calls = 0;
    const originalMethod = f.storage.reportStore[boundary].bind(f.storage.reportStore);
    f.storage.reportStore[boundary] = async (...args) => { calls++; await originalMethod(...args); throw original; };
    try {
      await assert.rejects(f.runtime.rerunPlan({ projectKey: f.projectKey, planId: 'plan' }), error => error === original);
      assert.equal(calls, 1); assert.deepEqual(f.submits, ['original.execute', 'original.report']);
      assert.equal(f.closes.length, 2);
      assert.match(await readFile(join(f.storage.paths.reportsDir, 'original.md'), 'utf8'), /runId: original/);
      if (boundary === 'appendHistory') {
        const rows = (await readFile(f.storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(JSON.parse);
        assert.equal(rows.length, 1); assert.equal(rows[0].runId, 'original');
      } else assert.equal(existsSync(f.storage.paths.runHistoryFile), false);
      await new Promise(done => setImmediate(done));
      assert.equal(calls, 1); assert.equal(f.submits.length, 2);
    } finally { await f.runtime.stop(); }
  });
}

test('ao-cycle original preapply unknown claim refuses before any gateway send', async () => {
  const f = await setup(), original = failure(); let claims = 0;
  const before = await f.storage.cycleStore.getRecord('cycle');
  f.storage.cycleStore.updateStatus = async (id, status) => {
    claims++; assert.equal(id, 'cycle'); assert.equal(status, 'result_unknown'); throw original;
  };
  try {
    await assert.rejects(f.runtime.applyCycle({ projectKey: f.projectKey, projectName: 'Original', workCycleId: 'cycle' }), error => error === original);
    assert.equal(claims, 1); assert.deepEqual(f.submits, []);
    assert.deepEqual(await f.storage.cycleStore.getRecord('cycle'), before);
    assert.equal(existsSync(f.storage.paths.discoveryLockFile), false);
  } finally { await f.runtime.stop(); }
});

for (const afterAppend of [false, true]) {
  test(`cron-run live terminal append refusal afterAppend=${afterAppend} retains one effect and no completion publication`, async () => {
    const home = await mkdtemp(join(base, 'cron-live-')), projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
    const task = { schemaVersion: 1, taskId: 'task', message: 'Original', status: 'scheduled', projectKey,
      sessionKey: 'cron:task', channelKey: 'cron', revision: 0, timezone: 'UTC',
      schedule: { type: 'once', runAt: now.toISOString() }, nextRunAt: now.toISOString(),
      createdAt: now.toISOString(), updatedAt: now.toISOString() };
    await store.putTask(task);
    const original = failure(), append = store.appendRun.bind(store), active = new Map(), phases = [];
    let effects = 0, appends = 0, deliveries = 0;
    store.appendRun = async row => { appends++; if (afterAppend) await append(row); throw original; };
    const fire = new CronFire({ store, now: () => now, defaultTimezone: 'UTC', runTimeoutMs: 1000,
      registerActiveRun(run) { active.set(run.runId, run); }, getActiveRun: id => active.get(id),
      unregisterActiveRun(id) { const value = active.get(id); active.delete(id); return value; },
      async releaseTaskSession() {}, onPhaseEvent: event => phases.push(event.phase),
      async onResultDelivery() { deliveries++; },
      gateway: { async *submitTurn() { effects++; yield { type: 'turn_completed', resultType: 'success', finishReason: 'completed', usage: {} }; },
        async abortTurn() { assert.fail('No abort'); } } });
    await assert.rejects(fire.runTask(task, 'original'), error => error === original);
    await fire.drain();
    assert.equal(effects, 1); assert.equal(appends, 1); assert.equal(deliveries, 0);
    assert.deepEqual(phases, ['cron_started']); assert.equal(active.size, 0);
    assert.equal((await store.getTask('task')).status, 'running');
    const rows = await store.listRuns(); assert.equal(rows.length, afterAppend ? 1 : 0);
    if (afterAppend) { assert.equal(rows[0].runId, 'original'); assert.equal(rows[0].outcome, 'completed'); }
  });
}
