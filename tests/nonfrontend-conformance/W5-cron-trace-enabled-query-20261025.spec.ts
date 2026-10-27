import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

test('W5 enabled native runtime trace does not replay original Cron mutation facts into durable Gateway entity queries', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-trace-query-'));
  const projectRoot = join(home, 'project'); await mkdir(projectRoot);
  await mkdir(join(home, 'projects', 'original'), { recursive: true });
  await writeFile(join(home, 'projects', 'original', '.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1,
    agent: { model: 'test/test', interactionProfile: 'headless' }, modules: { skills: { enabled: false } },
    extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const localOptions = { projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home, permissionMode: 'bypassPermissions' as const,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath,
      PILOTDECK_STORAGE_ROOT: join(home, 'trace-storage'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) };
  const sink = new RuntimeEntityStore();
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() },
    entityObservationSink: sink, cronLogger: { info() {}, warn() {} } });
  const local = createLocalGateway({ ...localOptions, ...bundle.getInitialGatewayOptions(), entityStore: sink });
  let submits = 0;
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn() { submits++; assert.fail('Future task must not execute'); },
    async abortTurn() { assert.fail('No active run'); }, async closeSession() {},
  } });
  let taskId = '', sessionId = '';
  const file = resolveCronPaths({ pilotHome: home, projectKey: projectRoot }).tasksFile;
  let bytes: Buffer, modified = 0;
  try {
    await local.ready; await bundle.start();
    const result = await local.gateway.cronCreate({ projectKey: projectRoot, message: 'before',
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    taskId = result.task.taskId; sessionId = result.task.sessionKey;
    assert.equal((await local.gateway.cronUpdate({ projectKey: projectRoot, taskId, expectedRevision: 0, message: 'after',
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } })).updated, true);
    bytes = await readFile(file); modified = (await stat(file)).mtimeMs;
    const query = { projectId: projectRoot, sessionId, entityType: 'cron.task', entityId: taskId, limit: 100 };
    const ambiguous = await local.gateway.entitiesQueryV2!(query);
    assert.equal(ambiguous.completeness, 'unavailable'); assert.ok(ambiguous.reasons.includes('entity_source_required'));
    assert.deepEqual([...ambiguous.sources!].sort(), ['runtime-live', 'runtime-trace']);
    const live = await local.gateway.entitiesQueryV2!({ ...query, sourceId: 'runtime-live' });
    const original = sink.query(query).records;
    assert.equal(live.durability, 'memory'); assert.equal(original.length, 2);
    assert.deepEqual(live.records.map(record => record.eventId), original.map(record => record.eventId));
    const durable = await local.gateway.entitiesQueryV2!({ ...query, sourceId: 'runtime-trace' });
    assert.equal(durable.durability, 'durable'); assert.equal(durable.completeness, 'unavailable');
    assert.deepEqual(durable.records, []);
    assert.ok(durable.reasons.includes('runtime_entity_history_unavailable'));
    assert.ok(durable.reasons.includes('runtime_entity_producer_coverage_unavailable'));
    assert.deepEqual(await readFile(file), bytes); assert.equal((await stat(file)).mtimeMs, modified);
  } finally { await bundle.stop(); await local.dispose(); }
  const coldBundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() }, cronLogger: { info() {}, warn() {} } });
  const cold = createLocalGateway({ ...localOptions, ...coldBundle.getInitialGatewayOptions() });
  coldBundle.attach({ updateSubsystems: cold.updateSubsystems, agentGateway: {
    async *submitTurn() { submits++; assert.fail('Future task must not execute'); },
    async abortTurn() { assert.fail('No active run'); }, async closeSession() {},
  } });
  try {
    await cold.ready;
    const listed = await cold.gateway.cronList({ projectKey: projectRoot, includeHistory: true });
    assert.equal(listed.tasks.length, 1); assert.equal(listed.tasks[0].revision, 1); assert.equal(listed.tasks[0].message, 'after');
    const query = { projectId: projectRoot, sessionId, entityType: 'cron.task', entityId: taskId, limit: 100 };
    for (const sourceId of ['runtime-live', 'runtime-trace']) {
      const page = await cold.gateway.entitiesQueryV2!({ ...query, sourceId });
      assert.equal(page.completeness, 'unavailable'); assert.deepEqual(page.records, []);
      assert.equal(page.durability, sourceId === 'runtime-live' ? 'memory' : 'durable');
    }
    assert.deepEqual(await readFile(file), bytes!); assert.equal((await stat(file)).mtimeMs, modified);
    assert.equal(submits, 0); assert.deepEqual(listed.recentRuns, []);
    t.diagnostic(JSON.stringify({ traceEnabled: true, liveMutationFacts: 2, coldTaskRevision: 1,
      durableEntityFacts: 0, submits, sourceSelectionRequired: true }));
  } finally { await coldBundle.stop(); await cold.dispose(); }
});
