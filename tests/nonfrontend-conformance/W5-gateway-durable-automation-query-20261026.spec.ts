import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

const out = process.env.W5_ARTIFACT_ROOT!;
assert.ok(out);
const timestamp = new Date(0).toISOString();
async function put(path: string, value: unknown, jsonl = false) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, jsonl ? (value as unknown[]).map(row => JSON.stringify(row) + '\n').join('') : JSON.stringify(value));
}
async function snapshot(root: string): Promise<unknown[]> {
  const result: unknown[] = [];
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name), info = await stat(path, { bigint: true });
    result.push({ path, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(path)).toString('base64') : null });
    if (entry.isDirectory()) result.push(...await snapshot(path));
  }
  return result;
}

test('W5 public cold Gateway reads durable Cron/AO sources with gaps and scope refusal without effects', { timeout: 30000 }, async () => {
  const home = await mkdtemp(join(out, 'gateway-durable-')), projectRoot = join(home, 'project');
  await mkdir(projectRoot);
  await mkdir(join(home, 'projects', 'registered'), { recursive: true });
  await writeFile(join(home, 'projects', 'registered', '.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await put(configPath, { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } });
  const cron = resolveCronPaths({ pilotHome: home, projectKey: projectRoot });
  const ao = resolveAlwaysOnPaths({ pilotHome: home, projectKey: projectRoot });
  const sessionId = 'original-session';
  const run = { schemaVersion: 1, runId: 'original-run', taskId: 'original-task', sessionKey: sessionId,
    startedAt: timestamp, finishedAt: timestamp, outcome: 'completed' };
  await put(cron.tasksFile, { schemaVersion: 1, tasks: [{ schemaVersion: 1, taskId: run.taskId, message: 'private message',
    schedule: { type: 'once', runAt: timestamp }, status: 'scheduled', sessionKey: sessionId, channelKey: 'api',
    createdAt: timestamp, updatedAt: timestamp, revision: 3 }] });
  await put(cron.runHistoryFile, [run], true);
  await put(ao.eventsFile, [{ schemaVersion: 1, eventId: 'original-phase', runId: sessionId, projectKey: projectRoot,
    timestamp, phase: 'run_completed', outcome: 'executed' }], true);
  await put(ao.planIndexFile, { schemaVersion: 1, plans: [{ id: 'original-plan', status: 'ready', sourceRunId: sessionId, createdAt: timestamp }] });
  await put(ao.cycleIndexFile, { schemaVersion: 1, cycles: [{ id: 'original-cycle', status: 'active', createdByRunId: sessionId, createdAt: timestamp }] });
  let modelAcquisitions = 0;
  const model = new ChainModel(async function* () { assert.fail('Query must not invoke a model'); });
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { modelAcquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title generation'); } }) });
  try {
    await local.ready;
    const bootModelAcquisitions = modelAcquisitions;
    const query = local.gateway.entitiesQueryV2!.bind(local.gateway);
    const scope = { projectId: projectRoot, sessionId };
    const before = [await snapshot(cron.projectDir), await snapshot(ao.projectDir)];
    const cronPage = await query({ ...scope, sourceId: 'cron.store', limit: 10 });
    const aoPage = await query({ ...scope, sourceId: 'always-on.store', limit: 10 });
    for (const page of [cronPage, aoPage]) {
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete');
      assert.deepEqual(page.reasons, []);
      assert.ok(page.records.every(record => record.correlation.projectId === undefined && record.correlation.sessionId === sessionId
        && (record.data.entityChange as any).entity.scope === 'authorized-session'));
    }
    assert.deepEqual(cronPage.records.map(record => (record.data.entityChange as any).entity.id).sort(), ['original-run', 'original-task']);
    assert.deepEqual(aoPage.records.map(record => (record.data.entityChange as any).entity.id).sort(), ['original-cycle', 'original-plan', sessionId]);
    assert.equal((cronPage.records.find(record => (record.data.entityChange as any).entity.type === 'cron.task')?.data.entityChange as any).afterRevision, 3);
    assert.equal(JSON.stringify(cronPage).includes('private message'), false);
    const filtered = await query({ ...scope, sourceId: 'cron.store', entityType: 'cron.run', operationId: run.runId });
    assert.equal(filtered.records.length, 1); assert.equal(filtered.records[0].correlation.operationId, run.runId);
    const short = await query({ ...scope, sourceId: 'always-on.store', limit: 1 });
    assert.equal(short.completeness, 'incomplete'); assert.deepEqual(short.reasons, ['always_on_history_limit']);
    const unsupported = await query({ ...scope, sourceId: 'cron.store', entityType: 'cron.run.event' });
    assert.equal(unsupported.completeness, 'unavailable'); assert.deepEqual(unsupported.records, []);
    assert.deepEqual(unsupported.reasons, ['entity_source_unavailable']);
    for (const sourceId of ['cron.store', 'always-on.store']) {
      assert.deepEqual((await query({ ...scope, sourceId, sessionId: 'foreign-session' })).records, []);
      await assert.rejects(query({ ...scope, sourceId, projectId: join(home, 'foreign-project') }),
        error => (error as { code?: string }).code === 'ENTITY_SCOPE_DENIED');
    }
    assert.deepEqual([await snapshot(cron.projectDir), await snapshot(ao.projectDir)], before);
    await put(cron.runHistoryFile, [run, ...Array.from({ length: 1001 }, (_, n) => ({ ...run, runId: `foreign-${n}`, sessionKey: 'foreign-session' }))], true);
    const limitedBefore = await snapshot(cron.projectDir);
    const limited = await query({ ...scope, sourceId: 'cron.store', entityType: 'cron.run' });
    assert.equal(limited.completeness, 'incomplete'); assert.deepEqual(limited.reasons, ['cron_history_limit']);
    assert.deepEqual(limited.records, []); assert.deepEqual(await snapshot(cron.projectDir), limitedBefore);
    await writeFile(cron.runHistoryFile, '{"schemaVersion":1');
    await writeFile(ao.eventsFile, '{"schemaVersion":1');
    const damagedBefore = [await snapshot(cron.projectDir), await snapshot(ao.projectDir)];
    const damagedCron = await query({ ...scope, sourceId: 'cron.store' });
    const damagedAo = await query({ ...scope, sourceId: 'always-on.store' });
    for (const [page, reason] of [[damagedCron, 'cron_source_incomplete'], [damagedAo, 'always_on_source_incomplete']] as const) {
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'incomplete');
      assert.deepEqual(page.reasons, [reason]); assert.deepEqual(page.records, []);
    }
    assert.deepEqual([await snapshot(cron.projectDir), await snapshot(ao.projectDir)], damagedBefore);
    assert.equal(modelAcquisitions, bootModelAcquisitions); assert.equal(model.requests.length, 0);
    await writeFile(join(home, 'observations.json'), JSON.stringify({ cronPage, aoPage, filtered, short, unsupported, limited,
      damagedCron, damagedAo, bootModelAcquisitions, modelAcquisitions, modelRequests: model.requests.length, storeReadOnly: true }, null, 2));
  } finally { await local.dispose(); }
});
