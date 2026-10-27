import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { RuntimeEntityStore, type EntitySourcePage } from '../../src/agent/runtime/observation/EntityTracking.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 2890 original native automation producers reach public Gateway entity query with exact identities and cold live-history boundary', async () => {
  const home: string = await mkdtemp(join(root!, 'automation-gateway-observation-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  await mkdir(join(home, 'projects', 'original'), { recursive: true }); await writeFile(join(home, 'projects', 'original', '.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey: projectRoot }), now = new Date();
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original public observation plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local', rationale: 'Local',
    dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const sink = new RuntimeEntityStore(), cron = defaultCronConfig(), alwaysOn = { ...defaultAlwaysOnConfig(), projects: { [projectRoot]: { enabled: true } } };
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron, alwaysOn }, entityObservationSink: sink,
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  const localOptions = { projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot, permissionMode: 'bypassPermissions' as const,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) };
  const local = createLocalGateway({ ...localOptions, ...bundle.getInitialGatewayOptions(), entityStore: sink });
  assert.ok(local.gateway.alwaysOnRerunPlan); assert.ok(local.gateway.entitiesQueryV2);
  const cronClosed = deferred(), submits: { runId?: string; sessionKey: string }[] = [];
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) { submits.push(input); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() { assert.fail('No abort expected'); }, async closeSession(input) { if (input.sessionKey.startsWith('cron:')) cronClosed.resolve(); },
  } });
  let queries: { projectId: string; sessionId: string; sourceId: string; entityType: string; entityId: string }[] = [];
  const files = [resolveCronPaths({ pilotHome: home, projectKey: projectRoot }).runHistoryFile, storage.paths.runHistoryFile, storage.paths.planIndexFile];
  let before: Buffer[] = [];
  try {
    await local.ready; await bundle.start();
    const { task } = await local.gateway.cronCreate({ projectKey: projectRoot, message: 'Original public Cron observation',
      schedule: { type: 'once', runAt: new Date(Date.now() + 50).toISOString() } });
    await cronClosed.promise; assert.equal(submits.length, 1); const cronRunId = submits[0].runId!;
    const result = await local.gateway.alwaysOnRerunPlan({ projectKey: projectRoot, planId: 'plan' }); assert.equal(result.error, undefined);
    assert.deepEqual(submits.map(input => input.runId), [cronRunId, result.runId + '.execute', result.runId + '.report']);
    queries = [
      { projectId: projectRoot, sessionId: task.sessionKey, sourceId: 'runtime-live', entityType: 'cron.run', entityId: cronRunId },
      { projectId: projectRoot, sessionId: DiscoveryFire.deriveExecutionSessionKey(projectRoot, result.runId), sourceId: 'runtime-live', entityType: 'always-on.phase', entityId: result.runId + '.execute' },
      { projectId: projectRoot, sessionId: DiscoveryFire.deriveReportSessionKey(projectRoot, result.runId), sourceId: 'runtime-live', entityType: 'always-on.phase', entityId: result.runId + '.report' },
    ];
    before = await Promise.all(files.map(file => readFile(file))); const callsBefore = submits.length;
    for (const query of queries) {
      const page: EntitySourcePage = await local.gateway.entitiesQueryV2({ ...query, limit: 100 });
      assert.equal(page.durability, 'memory'); assert.notEqual(page.completeness, 'complete'); assert.ok(page.reasons.includes('memory_history_process_local'));
      const internal = sink.query(query).records;
      assert.ok(page.records.length >= (query.entityType === 'cron.run' ? 2 : 1)); assert.equal(page.records.length, internal.length);
      assert.deepEqual(page.records.map(record => record.eventId), internal.map(record => record.eventId));
      assert.ok(internal.every(record => record.correlation.projectId === query.projectId && record.correlation.sessionId === query.sessionId && record.correlation.runId === query.entityId));
      assert.ok(page.records.every(record => record.correlation.projectId === undefined && record.correlation.runId === undefined
        && record.correlation.sessionId === query.sessionId.replaceAll(projectRoot, '[project]')));
      assert.ok(page.records.every(record => (record.data.entityChange as { entity: { id: string; scope: string } }).entity.id === query.entityId
        && (record.data.entityChange as { entity: { scope: string } }).entity.scope === 'authorized-session'));
      assert.deepEqual(page.records.map(record => ({ name: record.name, timestamp: record.timestamp, change: record.data.entityChange })),
        internal.map(record => { const change = record.data.entityChange as { entity: { type: string; id: string; owner: string }; action: string; phase: string };
          return { name: record.name, timestamp: record.timestamp, change: { entity: { ...change.entity, scope: 'authorized-session' },
            action: change.action, phase: change.phase, beforeRevision: undefined, afterRevision: undefined, receiptId: undefined } }; }));
      const phases = page.records.map(record => (record.data.entityChange as { phase: string }).phase);
      if (query.entityType === 'cron.run') assert.ok(phases.includes('started'));
      assert.ok(phases.includes('confirmed'));
      const other: EntitySourcePage = await local.gateway.entitiesQueryV2({ ...query, sessionId: 'foreign-session', limit: 100 }); assert.deepEqual(other.records, []);
      assert.deepEqual(sink.query(query).records, internal);
    }
    await assert.rejects(local.gateway.entitiesQueryV2({ ...queries[0], projectId: join(home, 'foreign-project') }), error => (error as { code?: string }).code === 'ENTITY_SCOPE_DENIED');
    assert.equal(submits.length, callsBefore); assert.deepEqual(await Promise.all(files.map(file => readFile(file))), before);
  } finally { await bundle.stop(); await local.dispose(); }
  const cold = createLocalGateway(localOptions);
  assert.ok(cold.gateway.entitiesQueryV2);
  try {
    await cold.ready;
    for (const query of queries) {
      const page: EntitySourcePage = await cold.gateway.entitiesQueryV2(query); assert.equal(page.durability, 'memory'); assert.equal(page.completeness, 'unavailable');
      assert.deepEqual(page.records, []); assert.ok(page.reasons.includes('entity_history_unavailable'));
    }
    assert.equal(submits.length, 3); assert.deepEqual(await Promise.all(files.map(file => readFile(file))), before);
  } finally { await cold.dispose(); }
});
