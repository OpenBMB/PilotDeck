import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const root = process.env.W6_ARTIFACT_ROOT;
const candidate = process.env.W6_CANDIDATE_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const { createAlwaysOnRuntime } = await load('always-on/runtime/AlwaysOnRuntime.js');
const { defaultAlwaysOnConfig } = await load('always-on/config/parseAlwaysOnConfig.js');
const { createNativeAlwaysOnProjectStorageProvider } = await load('always-on/runtime/AlwaysOnProjectStorageProvider.js');
const { AlwaysOnRunContextRegistry } = await load('always-on/runtime/AlwaysOnRunContextRegistry.js');
const { SessionConfigOverrides } = await load('always-on/runtime/SessionConfigOverrides.js');
const { AlwaysOnEventStore } = await load('always-on/storage/AlwaysOnEventStore.js');
const { createLocalGateway } = await load('cli/createLocalGateway.js');
const { createProjectId } = await load('pilot/index.js');
const { DEFAULT_MODEL_CAPABILITIES } = await load('model/protocol/capabilities.js');
const now = new Date('2026-10-27T00:00:00Z');
const observations = [];
const save = async row => {
  observations.push(row);
  await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2) + '\n');
  console.log(JSON.stringify(row));
};
async function snapshot(directory) {
  const result = [];
  for (const entry of (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name), info = await fs.stat(file, { bigint: true });
    result.push({ file, mtimeNs: String(info.mtimeNs), bytes: entry.isFile() ? (await fs.readFile(file)).toString('base64') : null });
    if (entry.isDirectory()) result.push(...await snapshot(file));
  }
  return result;
}
async function setup(name) {
  const home = path.join(root, name), projectKey = path.join(home, 'project');
  await fs.mkdir(projectKey, { recursive: true });
  const nativeProvider = createNativeAlwaysOnProjectStorageProvider();
  const storage = nativeProvider.create({ pilotHome: home, projectKey });
  const workspace = path.join(storage.paths.snapshotsDir, 'original'); await fs.mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original finite plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
  const submits = [], closes = [], records = [];
  let identity = 0;
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => identity++ === 0 ? 'original-run' : 'original-event-' + identity,
    alwaysOnStorageProvider: { create: () => storage },
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true,
    entityObservationSink: { emit(record) { records.push(record); } }, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push({ runId: input.runId, sessionKey: input.sessionKey });
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async closeSession(input) { closes.push(input.sessionKey); }, async abortTurn() { assert.fail('No abort'); } });
  return { home, projectKey, storage, nativeProvider, runtime, contexts, overrides, submits, closes, records };
}

for (const boundary of ['writeReport', 'appendHistory']) {
  test(`AO ${boundary} original physical commit then ACK refusal retains cold partial facts and no automatic resend`, async () => {
    const f = await setup(boundary), original = Object.assign(new Error('Original ' + boundary + ' ACK refused'), { code: 'RESULT_UNKNOWN' });
    const method = f.storage.reportStore[boundary].bind(f.storage.reportStore);
    let calls = 0, physicallyCommitted = false;
    f.storage.reportStore[boundary] = async (...args) => {
      calls++; await method(...args); physicallyCommitted = true; throw original;
    };
    try {
      await assert.rejects(f.runtime.rerunPlan({ projectKey: f.projectKey, planId: 'plan' }), error => error === original);
      await f.runtime.stop();
      assert.equal(physicallyCommitted, true); assert.equal(calls, 1);
      assert.deepEqual(f.submits.map(row => row.runId), ['original-run.execute', 'original-run.report']);
      assert.equal(f.closes.length, 2); assert.deepEqual(f.contexts.list(), []);
      assert.ok(f.closes.every(key => f.overrides.get(key) === undefined));
      await assert.rejects(fs.access(f.storage.paths.discoveryLockFile), { code: 'ENOENT' });
      const reportFile = path.join(f.storage.paths.reportsDir, 'original-run.md');
      const report = await fs.readFile(reportFile, 'utf8'); assert.match(report, /runId: original-run/);
      const before = await snapshot(f.storage.paths.projectDir), cold = [];
      for (let i = 0; i < 2; i++) {
        const storage = f.nativeProvider.create({ pilotHome: f.home, projectKey: f.projectKey });
        const plan = await storage.planStore.getRecord('plan'), state = await storage.stateStore.read(now);
        const cycle = await storage.cycleStore.getRecord('cycle');
        assert.equal(plan.status, boundary === 'writeReport' ? 'executing' : 'completed_no_report');
        assert.equal(plan.workCycleId, 'cycle'); assert.equal(cycle.status, 'active');
        assert.equal(state.lastRunId, boundary === 'writeReport' ? undefined : 'original-run');
        assert.equal(await fs.readFile(reportFile, 'utf8'), report);
        let rows = [];
        if (boundary === 'appendHistory') {
          rows = (await fs.readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
          assert.equal(rows.length, 1); assert.equal(rows[0].runId, 'original-run'); assert.equal(rows[0].outcome, 'executed');
        } else await assert.rejects(fs.access(storage.paths.runHistoryFile), { code: 'ENOENT' });
        cold.push({ planStatus: plan.status, lastRunId: state.lastRunId ?? null, cycleStatus: cycle.status, historyRows: rows.length });
        assert.deepEqual(await snapshot(storage.paths.projectDir), before);
      }
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(calls, 1); assert.equal(f.submits.length, 2); assert.equal(f.closes.length, 2);
      await save({ boundary, candidate: process.env.W6_CANDIDATE_COMMIT, originalErrorIdentity: true,
        nativePhysicalCommit: true, calls, sends: f.submits, closes: 2, cold, coldBytesAndMtimesUnchanged: true,
        automaticResend: 0, explicitRetryNotAttempted: true, crossStoreAtomicity: false, home: f.home });
    } finally { await f.runtime.stop(); }
  });
}

test('AO advisory prewrite phase loss must propagate incomplete through actual public durable Gateway query', async () => {
  const f = await setup('phase'), original = Object.assign(new Error('Original execution_completed append refused'), { code: 'EIO' });
  const append = f.storage.eventStore.appendEvent.bind(f.storage.eventStore);
  const attempts = [], native = new AlwaysOnEventStore(f.storage.paths);
  f.storage.eventStore.appendEvent = async event => {
    attempts.push(event);
    if (event.phase === 'execution_completed') throw original;
    await append(event);
  };
  let local, providerCalls = 0;
  try {
    assert.deepEqual(await f.runtime.rerunPlan({ projectKey: f.projectKey, planId: 'plan' }), { runId: 'original-run', error: undefined });
    await f.runtime.stop();
    assert.equal(attempts.length, 6);
    const events = await native.readEvents(); assert.equal(events.length, 5);
    assert.equal(events.some(event => event.phase === 'execution_completed'), false);
    assert.equal(events.some(event => event.phase === 'run_completed'), true);
    const diagnostics = f.records.filter(record => record.name === 'always-on.phase.source-incomplete');
    assert.equal(diagnostics.length, 1); assert.equal(diagnostics[0].data.completeness, 'incomplete');
    assert.equal(diagnostics[0].data.reason, 'advisory_append_failed');
    assert.deepEqual(f.submits.map(row => row.runId), ['original-run.execute', 'original-run.report']);
    assert.equal(f.closes.length, 2);
    const registration = path.join(f.home, 'projects', createProjectId(f.projectKey));
    await fs.mkdir(registration, { recursive: true }); await fs.writeFile(path.join(registration, '.cwd'), f.projectKey);
    const config = path.join(f.projectKey, 'pilotdeck.yaml');
    await fs.writeFile(config, 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
    const model = { async *stream() { providerCalls++; assert.fail('No model'); }, async complete() { providerCalls++; assert.fail('No model'); },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ['text'] }),
      getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined };
    local = createLocalGateway({ projectRoot: f.projectKey, pilotHome: f.home, builtinPlugins: [],
      env: { ...process.env, PILOT_HOME: f.home, PILOTDECK_CONFIG_PATH: config }, __testModelFactory: () => model });
    await local.ready;
    const before = await snapshot(f.storage.paths.projectDir), pages = [];
    for (let i = 0; i < 2; i++) {
      const page = await local.gateway.entitiesQuery({ projectId: f.projectKey, sessionId: f.submits[0].sessionKey,
        sourceId: 'always-on.store', entityType: 'always-on.phase', operationId: 'original-run', limit: 100 });
      pages.push(page); assert.equal(page.records.length, 5);
      assert.equal(page.records.some(record => record.data.entityChange.action === 'execution_completed'), false);
      assert.deepEqual(await snapshot(f.storage.paths.projectDir), before);
    }
    assert.deepEqual(pages[0], pages[1]); assert.equal(providerCalls, 0);
    const row = { boundary: 'phase-query', candidate: process.env.W6_CANDIDATE_COMMIT, home: f.home,
      contract: 'Phase events advisory; failed append remains visible without changing business settlement.',
      refusedPhase: 'execution_completed', attempts: attempts.map(event => ({ eventId: event.eventId, phase: event.phase })),
      nativeEvents: events, diagnostics, pages, businessResultSuccess: true, nativeHistoryOutcome: 'executed',
      sourceBytesAndMtimesUnchanged: true, dispatches: 2, closes: 2, providerCalls, automaticResend: 0,
      expectedQueryCompleteness: 'incomplete', actualQueryCompleteness: pages[0].completeness };
    await save(row);
    assert.equal(pages[0].completeness, 'incomplete', 'Lost original advisory phase must not be presented as complete durable phase history');
  } finally { await local?.dispose(); await f.runtime.stop(); }
});
