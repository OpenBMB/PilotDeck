import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { ChannelLeaseRegistry } from '../../src/always-on/runtime/ChannelLeaseRegistry.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 0750 Always-On scheduler stopped during native dormancy restore does not acquire a late watcher', async () => {
  const home = await mkdtemp(join(root, 'ao-start-stop-watcher-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const now = new Date('2026-10-23T00:00:00Z'); const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const stateStore = new DiscoveryStateStore(paths); await stateStore.setDormant(now);
  const originalRead = stateStore.read.bind(stateStore); let entered!: () => void, release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  stateStore.read = async date => { const state = await originalRead(date); entered(); await gate; return state; };
  const originalWatch = fs.watch; let acquired = 0, closed = 0, effects = 0;
  (fs as any).watch = () => { acquired++; return { on() { return this; }, close() { closed++; } }; }; syncBuiltinESMExports();
  const scheduler = new DiscoveryScheduler({ config: defaultAlwaysOnConfig(), projectKey, paths, stateStore,
    cycleStore: createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey }).cycleStore,
    leases: new ChannelLeaseRegistry(() => now), isSessionInFlight: () => false,
    fire: { async run() { effects++; throw Error('No fire after stop'); } } as never, now: () => now, uuid: () => 'forbidden',
    logger: { info() {}, warn() {} } });
  const starting = scheduler.start(); let lateAcquisitions = -1, closedAtFirstStop = -1;
  try {
    await began; const stopping = scheduler.stop(); assert.equal(acquired, 0); closedAtFirstStop = closed;
    release(); await Promise.all([starting, stopping]); lateAcquisitions = acquired;
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'project_disabled' }); assert.equal(effects, 0);
  } finally { release(); await Promise.allSettled([starting]); await scheduler.stop(); (fs as any).watch = originalWatch; syncBuiltinESMExports(); }
  assert.equal(closed, acquired, 'Every fake native watcher is cleaned by teardown'); assert.equal(closedAtFirstStop, 0);
  assert.equal(lateAcquisitions, 0, 'A stopped scheduler must not acquire a watcher when its original state read resumes');
});

test('W5 0745 Always-On manager stop fences every project before awaiting the first admitted original run', async () => {
  const home = await mkdtemp(join(root, 'ao-manager-stop-admission-')); const projects = [join(home, 'one'), join(home, 'two')];
  const now = new Date('2026-10-23T00:00:00Z'); const native = createNativeAlwaysOnProjectStorageProvider();
  for (const projectKey of projects) {
    const storage = native.create({ pilotHome: home, projectKey }); const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    await storage.stateStore.setActiveWorkCycleId('cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original project plan');
    await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local',
      rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  }
  const config = defaultAlwaysOnConfig(); config.projects = Object.fromEntries(projects.map(projectKey => [projectKey, { enabled: true }]));
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'original-parent' });
  let entered!: () => void, release!: () => void; const began = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; }); const submits: string[] = [], closes: string[] = [];
  manager.bindAgentGateway({ async *submitTurn(input) { submits.push(`${input.projectKey}:${input.runId}`);
    if (input.projectKey === projects[0] && input.runId === 'original-parent.execute') { entered(); await gate; }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
  const original = manager.rerunPlan({ projectKey: projects[0], planId: 'plan' }); let stopping: Promise<void> | undefined;
  let late: Awaited<ReturnType<typeof manager.rerunPlan>> | undefined;
  try {
    await began; stopping = manager.stop(); let drained = false; void stopping.then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false);
    late = await manager.rerunPlan({ projectKey: projects[1], planId: 'plan' });
  } finally { release(); await Promise.allSettled([original, ...(stopping ? [stopping] : [])]); await manager.stop(); }
  assert.ok(closes.every(key => manager.getSessionOverrides().get(key) === undefined));
  const lateSubmits = submits.filter(value => value.startsWith(projects[1] + ':'));
  assert.deepEqual(lateSubmits, [], `Manager admitted effects in a later project during stop: ${lateSubmits.join(', ')}`);
  assert.equal(late?.error?.code, 'not_ready');
});

test('W5 0725 public Cron history zero limit returns no records without rewriting original source', async () => {
  const home = await mkdtemp(join(root, 'cron-zero-limit-')); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths);
  await store.appendRun({ schemaVersion: 1, runId: 'original', taskId: 'task', sessionKey: 'original-session',
    projectKey, startedAt: '2026-10-23T00:00:00Z', outcome: 'completed' });
  const original = await readFile(paths.runHistoryFile); const mtime = (await stat(paths.runHistoryFile)).mtimeMs;
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, skipToolCreation: true });
  let result;
  try { result = await runtime.listTasks({ includeHistory: true, limit: 0 }); } finally { await runtime.stop(); }
  assert.ok((await readFile(paths.runHistoryFile)).equals(original)); assert.equal((await stat(paths.runHistoryFile)).mtimeMs, mtime);
  assert.deepEqual(result.recentRuns, [], 'An explicit zero result bound must not expand to the entire history');
});

test('W5 0725 Always-On decoded event missing timestamp is explicitly refused or excluded from successful records', async () => {
  const home = await mkdtemp(join(root, 'ao-event-shape-')); const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  await mkdir(dirname(paths.eventsFile), { recursive: true });
  const original = [
    { schemaVersion: 1, eventId: 'original', runId: 'parent', projectKey: paths.projectKey, phase: 'run_completed', timestamp: '2026-10-23T00:00:00Z' },
    { schemaVersion: 1, eventId: 'missing-timestamp' },
  ].map(JSON.stringify).join('\n') + '\n';
  await writeFile(paths.eventsFile, original); const mtime = (await stat(paths.eventsFile)).mtimeMs;
  let error: unknown; let records: unknown[] = [];
  try { records = await new AlwaysOnEventStore(paths).readEvents(); } catch (caught) { error = caught; }
  assert.equal(await readFile(paths.eventsFile, 'utf8'), original); assert.equal((await stat(paths.eventsFile)).mtimeMs, mtime);
  assert.ok(!(error instanceof TypeError), 'Decoded invalid event must not crash timestamp sorting');
  assert.ok(error instanceof Error || records.every(event => typeof (event as any)?.timestamp === 'string'),
    'Missing required timestamp must be explicitly refused or excluded from successful records');
});

test('W5 0725 Always-On future event version is explicitly refused before presenting successful history', async () => {
  const home = await mkdtemp(join(root, 'ao-event-version-')); const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: join(home, 'project') });
  await mkdir(dirname(paths.eventsFile), { recursive: true });
  const original = JSON.stringify({ schemaVersion: 999, eventId: 'future', runId: 'parent', projectKey: paths.projectKey,
    phase: 'future-phase', timestamp: '2026-10-23T00:00:00Z' }) + '\n';
  await writeFile(paths.eventsFile, original); const mtime = (await stat(paths.eventsFile)).mtimeMs;
  let error: unknown;
  try { await new AlwaysOnEventStore(paths).readEvents(); } catch (caught) { error = caught; }
  assert.equal(await readFile(paths.eventsFile, 'utf8'), original); assert.equal((await stat(paths.eventsFile)).mtimeMs, mtime);
  assert.ok(error instanceof Error && /schema|version|unsupported|incompatible/i.test(error.message),
    'Unsupported persisted event version must not appear as a supported successful record');
});

test('W5 0725 concurrent public Always-On reruns admit at most one execution for the same original ready plan', async () => {
  const home = await mkdtemp(join(root, 'ao-rerun-admission-')); const projectKey = join(home, 'project');
  const now = new Date('2026-10-23T00:00:00Z'); const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original ready plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const getRecord = storage.planStore.getRecord.bind(storage.planStore); let reads = 0;
  storage.planStore.getRecord = async id => {
    const original = await getRecord(id); const number = ++reads;
    if (number <= 2) await new Promise(resolve => setImmediate(resolve));
    return original;
  };
  let serial = 0; const submits: string[] = [], closes: string[] = [];
  const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => `concurrent-${++serial}`, alwaysOnStorageProvider: { create: () => storage }, runContexts: contexts,
    sessionOverrides: overrides, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn(input) { submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
  const pending = [runtime.rerunPlan({ projectKey, planId: 'plan' }), runtime.rerunPlan({ projectKey, planId: 'plan' })];
  try { await Promise.all(pending); } finally { await Promise.allSettled(pending); await runtime.stop(); }
  assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
  const executionSubmits = submits.filter(id => id.endsWith('.execute'));
  const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.ok(history.every(record => record.planId === 'plan' && record.workCycleId === 'cycle'));
  assert.ok(executionSubmits.length <= 1, `Original ready plan was executed ${executionSubmits.length} times: ${executionSubmits.join(', ')}`);
});

test('W5 0725 public Always-On rerun refuses unknown persisted plan status before execution and source rewrite', async () => {
  const home = await mkdtemp(join(root, 'ao-plan-status-')); const projectKey = join(home, 'project');
  const now = new Date('2026-10-23T00:00:00Z'); const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original future-status plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const index = JSON.parse(await readFile(storage.paths.planIndexFile, 'utf8')); index.plans[0].status = 'future-plan-status';
  const original = JSON.stringify(index); await writeFile(storage.paths.planIndexFile, original);
  let submissions = 0; const contexts = new AlwaysOnRunContextRegistry(); const overrides = new SessionConfigOverrides();
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'future-status-parent', alwaysOnStorageProvider: { create: () => storage }, runContexts: contexts,
    sessionOverrides: overrides, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() { submissions++; yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() {}, async closeSession() {} });
  let failure: unknown; try { await runtime.rerunPlan({ projectKey, planId: 'plan' }); } catch (error) { failure = error; }
  finally { await runtime.stop(); }
  assert.deepEqual(contexts.list(), []);
  const current = await readFile(storage.paths.planIndexFile, 'utf8');
  assert.equal(submissions, 0, `Unknown persisted plan enum admitted ${submissions} phase requests; original plan preserved=${current === original}; rejected=${failure instanceof Error}`);
  assert.equal(current, original);
});

test('W5 0730 public Always-On apply refuses unknown persisted cycle status before Gateway effect and source rewrite', async () => {
  const home = await mkdtemp(join(root, 'ao-cycle-status-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const now = new Date('2026-10-23T00:00:00Z'); const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await writeFile(join(projectKey, 'local.txt'), 'original\n'); await writeFile(join(workspace, 'local.txt'), 'candidate\n');
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  const index = JSON.parse(await readFile(storage.paths.cycleIndexFile, 'utf8')); index.cycles[0].status = 'future-cycle-status';
  const original = JSON.stringify(index); await writeFile(storage.paths.cycleIndexFile, original);
  let submissions = 0; const statusesAtSubmit: string[] = []; const overrides = new SessionConfigOverrides(); const closes: string[] = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, now: () => now,
    uuid: () => 'future-cycle-parent', alwaysOnStorageProvider: { create: () => storage }, sessionOverrides: overrides, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() {
    submissions++; statusesAtSubmit.push((await storage.cycleStore.getRecord('cycle'))!.status);
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
  let failure: unknown; let result;
  try { result = await runtime.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Local fixture' }); } catch (error) { failure = error; }
  finally { await runtime.stop(); }
  assert.ok(closes.every(key => overrides.get(key) === undefined));
  assert.equal(await readFile(join(projectKey, 'local.txt'), 'utf8'), 'original\n');
  const current = await readFile(storage.paths.cycleIndexFile, 'utf8');
  assert.equal(submissions, 0, `Unknown cycle enum admitted ${submissions} apply requests; atSubmit=${statusesAtSubmit.join(',')}; original preserved=${current === original}; rejected=${failure instanceof Error}; resultError=${result?.error?.code}`);
  assert.equal(current, original);
});

test('W5 0735 Always-On public stop waits original admitted phase event writes before reporting drained', async () => {
  const home = await mkdtemp(join(root, 'ao-phase-write-drain-')); const projectKey = join(home, 'project');
  const now = new Date('2026-10-23T00:00:00Z'); const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original phase-write fixture');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const append = storage.eventStore.appendEvent.bind(storage.eventStore); const writes: Promise<void>[] = []; let completed = 0;
  storage.eventStore.appendEvent = event => {
    const pending = gate.then(async () => { await append(event); completed++; }); writes.push(pending); return pending;
  };
  let serial = 0; const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => `phase-drain-${++serial}`, alwaysOnStorageProvider: { create: () => storage }, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() { yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() {}, async closeSession() {} });
  let stopFinishedBeforeRelease = false; let admittedAtStop = 0;
  try {
    assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error, undefined);
    admittedAtStop = writes.length; assert.ok(admittedAtStop >= 6); assert.equal(completed, 0);
    let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
    await new Promise(resolve => setImmediate(resolve)); stopFinishedBeforeRelease = stopped;
    release(); await stopping; await Promise.all(writes);
  } finally { release(); await Promise.allSettled(writes); await runtime.stop(); }
  assert.equal(completed, admittedAtStop);
  assert.equal(stopFinishedBeforeRelease, false, `stop reported drained while ${admittedAtStop} original phase-event writes remained pending`);
});
