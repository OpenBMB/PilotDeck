import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

async function put(path: string, value: unknown, jsonl = false) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, jsonl ? (value as unknown[]).map(row => JSON.stringify(row) + '\n').join('') : JSON.stringify(value));
}
async function snapshot(root: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name), info = await stat(path, { bigint: true });
    rows.push({ path, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(path)).toString('base64') : null });
    if (entry.isDirectory()) rows.push(...await snapshot(path));
  }
  return rows;
}

test('W5 SDK WebSocket durable Cron/AO query preserves source identity, gap reasons and scope refusal', { timeout: 30000 }, async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'wire-durable-'));
  const projectRoot = join(home, 'project'), configPath = join(home, 'pilotdeck.yaml');
  await mkdir(projectRoot);
  await mkdir(join(home, 'projects', 'registered'), { recursive: true });
  await writeFile(join(home, 'projects', 'registered', '.cwd'), projectRoot);
  await put(configPath, { schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } });
  const cron = resolveCronPaths({ pilotHome: home, projectKey: projectRoot });
  const ao = resolveAlwaysOnPaths({ pilotHome: home, projectKey: projectRoot });
  const sessionId = 'wire-saved-session', timestamp = '2026-10-20T00:00:00.000Z';
  await put(cron.tasksFile, { schemaVersion: 1, tasks: [{ schemaVersion: 1, taskId: 'wire-task', message: 'private wire message',
    schedule: { type: 'once', runAt: timestamp }, status: 'result_unknown', sessionKey: sessionId, channelKey: 'api',
    createdAt: timestamp, updatedAt: timestamp, revision: 7 }] });
  await put(cron.runHistoryFile, [{ schemaVersion: 1, runId: 'wire-run', taskId: 'wire-task', sessionKey: sessionId,
    startedAt: timestamp, finishedAt: timestamp, outcome: 'result_unknown' }], true);
  // This seed tests transport only. Actual AO phase sessions use a different key; their original red remains open.
  await put(ao.eventsFile, [{ schemaVersion: 1, eventId: 'wire-phase', runId: sessionId, projectKey: projectRoot,
    timestamp, phase: 'run_completed', outcome: 'executed' }], true);
  let modelAcquisitions = 0;
  const model = new ChainModel(async function* () { assert.fail('Wire query invoked model'); });
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { modelAcquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('Wire query generated title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  try {
    await local.ready;
    const bootModelAcquisitions = modelAcquisitions;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-durable-wire-query' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' });
    const info = await transport.connect();
    assert.ok(info.capabilities.includes('entities_query_v2'));
    const entities = experimentalEntities(transport), scope = { projectId: projectRoot, sessionId };
    const before = [await snapshot(cron.projectDir), await snapshot(ao.projectDir)];
    const cronPage = await entities.query({ ...scope, sourceId: 'cron.store' });
    const aoPage = await entities.query({ ...scope, sourceId: 'always-on.store' });
    assert.deepEqual(cronPage.records.map(row => row.data.entityChange.entity.id).sort(), ['wire-run', 'wire-task']);
    assert.deepEqual(aoPage.records.map(row => row.data.entityChange.entity.id), [sessionId]);
    for (const page of [cronPage, aoPage]) {
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
      assert.ok(page.records.every(row => row.correlation.sessionId === sessionId && row.correlation.projectId === undefined
        && row.data.entityChange.entity.scope === 'authorized-session'));
    }
    assert.equal(cronPage.records.find(row => row.data.entityChange.entity.id === 'wire-task')!.data.entityChange.afterRevision, 7);
    assert.ok(cronPage.records.every(row => row.data.entityChange.phase === 'result_unknown'));
    assert.equal(JSON.stringify(cronPage).includes('private wire message'), false);
    const selected = await entities.query({ ...scope, sourceId: 'cron.store', entityType: 'cron.run', operationId: 'wire-run' });
    assert.deepEqual(selected.records.map(row => row.correlation.operationId), ['wire-run']);
    const unsupported = await entities.query({ ...scope, sourceId: 'cron.store', entityType: 'cron.run.event' });
    assert.equal(unsupported.completeness, 'unavailable'); assert.deepEqual(unsupported.reasons, ['entity_source_unavailable']);
    assert.deepEqual(unsupported.records, []);
    for (const sourceId of ['cron.store', 'always-on.store']) {
      assert.deepEqual((await entities.query({ ...scope, sourceId, sessionId: 'foreign-session' })).records, []);
      await assert.rejects(entities.query({ ...scope, sourceId, projectId: join(home, 'foreign') }), { code: 'entity_scope_denied' });
    }
    assert.deepEqual([await snapshot(cron.projectDir), await snapshot(ao.projectDir)], before);
    await writeFile(cron.runHistoryFile, '{"schemaVersion":1');
    await writeFile(ao.eventsFile, '{"schemaVersion":1');
    const damagedBefore = [await snapshot(cron.projectDir), await snapshot(ao.projectDir)];
    const damaged = [];
    for (const [sourceId, reason] of [['cron.store', 'cron_source_incomplete'], ['always-on.store', 'always_on_source_incomplete']]) {
      const page = await entities.query({ ...scope, sourceId });
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'incomplete');
      assert.deepEqual(page.reasons, [reason]); assert.deepEqual(page.records, []); damaged.push(page);
    }
    assert.deepEqual([await snapshot(cron.projectDir), await snapshot(ao.projectDir)], damagedBefore);
    assert.equal(modelAcquisitions, bootModelAcquisitions); assert.equal(model.requests.length, 0);
    await writeFile(join(home, 'wire-observations.json'), JSON.stringify({ cronPage, aoPage, selected, unsupported, damaged,
      bootModelAcquisitions, modelAcquisitions, modelRequests: model.requests.length, storeReadOnly: true,
      transport: 'actual loopback WebSocket and SDK source;one process;seeded stores;not actual AO phase mapping acceptance' }, null, 2));
  } finally {
    transport?.close();
    try { await server?.close(); } finally { await local.dispose(); }
  }
});
