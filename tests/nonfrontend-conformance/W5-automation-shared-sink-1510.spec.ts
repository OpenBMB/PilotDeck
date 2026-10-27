import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 1510 native Cron and Always-On publish exact identities to one shared sink with read-only lifecycle and cold boundaries', async () => {
  const home = await mkdtemp(join(root!, 'automation-shared-sink-')), projectKey = join(home, 'project');
  const sink = new RuntimeEntityStore(), cronPaths = resolveCronPaths({ pilotHome: home, projectKey });
  const cronStore = new CronTaskStore(cronPaths);
  await cronStore.putTask({ schemaVersion: 1, taskId: 'original-task', message: 'Local', status: 'scheduled',
    sessionKey: 'cron:original', channelKey: 'cron', projectKey, timezone: 'UTC', revision: 0,
    schedule: { type: 'once', runAt: now.toISOString() }, nextRunAt: now.toISOString(), createdAt: now.toISOString(), updatedAt: now.toISOString() });
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.stateStore.setActiveWorkCycleId('cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original shared sink plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: now.toISOString(), status: 'ready', summary: 'Local', rationale: 'Local',
    dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const calls: string[] = [];
  const gateway = { async *submitTurn(input: { runId?: string }) {
    calls.push(input.runId!); yield { type: 'turn_completed' as const, usage: {}, resultType: 'success' as const, finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort expected'); }, async closeSession() {} };
  const cron = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store: cronStore,
    now: () => now, uuid: () => 'cron-parent', entityObservationSink: sink, skipToolCreation: true });
  const ao = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey,
    now: () => now, uuid: () => 'ao-parent', entityObservationSink: sink, skipToolCreation: true });
  cron.bindAgentGateway(gateway); ao.bindAgentGateway(gateway);
  try {
    await cron.runTickOnce(); await cron.stop();
    assert.equal((await ao.rerunPlan({ projectKey, planId: 'plan' })).error, undefined); await ao.stop();
    assert.deepEqual(calls, ['cron-parent', 'ao-parent.execute', 'ao-parent.report']);
    const cronHistory = await cronStore.listRuns(); assert.equal(cronHistory.length, 1); assert.equal(cronHistory[0].runId, 'cron-parent');
    const aoHistory = JSON.parse((await readFile(storage.paths.runHistoryFile, 'utf8')).trim()); assert.equal(aoHistory.runId, 'ao-parent');
    const queries = [
      { projectId: projectKey, sessionId: 'cron:original', entityType: 'cron.run', entityId: 'cron-parent' },
      { projectId: projectKey, sessionId: DiscoveryFire.deriveExecutionSessionKey(projectKey, 'ao-parent'), entityType: 'always-on.phase', entityId: 'ao-parent.execute' },
      { projectId: projectKey, sessionId: DiscoveryFire.deriveReportSessionKey(projectKey, 'ao-parent'), entityType: 'always-on.phase', entityId: 'ao-parent.report' },
    ];
    const files = [cronPaths.runHistoryFile, storage.paths.runHistoryFile, storage.paths.planIndexFile, storage.paths.stateFile];
    const before = await Promise.all(files.map(file => readFile(file, 'utf8')));
    const selected = queries.map(query => sink.query(query));
    for (const [index, history] of selected.entries()) {
      assert.equal(history.durability, 'memory'); assert.equal(history.completeness, 'process_local'); assert.ok(history.records.length > 0);
      assert.ok(history.records.every(record => record.correlation.runId === queries[index].entityId));
      assert.ok(history.records.every(record => (record.data.entityChange as { entity: { id: string } }).entity.id === queries[index].entityId));
      assert.deepEqual(sink.query(queries[index]), history);
      assert.deepEqual(sink.query({ ...queries[index], projectId: join(home, 'other') }).records, []);
      const source = sink.source({ projectId: projectKey, sessionId: queries[index].sessionId });
      const page = await source.read({ scope: { projectId: projectKey, sessionId: queries[index].sessionId }, entityType: queries[index].entityType, limit: 20 });
      assert.equal(page.durability, 'memory'); assert.ok(page.reasons.includes('memory_history_process_local')); assert.deepEqual(page.records, history.records);
    }
    assert.ok(selected[0].records.some(record => (record.data.entityChange as { phase: string }).phase === 'started'));
    assert.ok(selected[0].records.some(record => (record.data.entityChange as { phase: string }).phase === 'confirmed'));
    const freshSink = new RuntimeEntityStore();
    const coldCron = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, entityObservationSink: freshSink, skipToolCreation: true });
    const coldAo = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: home, projectKey, entityObservationSink: freshSink, skipToolCreation: true });
    try {
      coldCron.bindAgentGateway(gateway); coldAo.bindAgentGateway(gateway);
      const cold = await coldCron.listTasks({ includeHistory: true }); assert.equal(cold.recentRuns?.[0].runId, 'cron-parent');
      for (const query of queries) assert.deepEqual(freshSink.query(query).records, []);
      assert.deepEqual(queries.map(query => sink.query(query)), selected);
      assert.deepEqual(calls, ['cron-parent', 'ao-parent.execute', 'ao-parent.report']);
      assert.deepEqual(await Promise.all(files.map(file => readFile(file, 'utf8'))), before);
    } finally { await coldCron.stop(); await coldAo.stop(); }
  } finally { await cron.stop(); await ao.stop(); }
});
