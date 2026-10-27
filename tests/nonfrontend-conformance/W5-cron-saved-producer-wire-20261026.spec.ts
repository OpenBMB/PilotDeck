import assert from 'node:assert/strict';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { resolveCronPaths, cronRunEventsPath } from '../../src/cron/storage/CronPaths.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

async function snapshot(root: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name), info = await stat(path, { bigint: true });
    rows.push({ path, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(path)).toString('base64') : null });
    if (entry.isDirectory()) rows.push(...await snapshot(path));
  }
  return rows;
}

test('W5 saved actual CronFire run crosses cold SDK WebSocket without replay or native identity rewrite', { timeout: 30000 }, async () => {
  const home = process.env.W5_CRON_SAVED_HOME!;
  const original = JSON.parse(await readFile(join(home, 'event-query-observations.json'), 'utf8'));
  const projectRoot = original.runs[0].projectKey;
  assert.equal(original.dispatches, 1); assert.deepEqual(original.releases, [original.sessionId]);
  assert.equal(original.runs.length, 1); assert.equal(original.runs[0].outcome, 'completed');
  const paths = resolveCronPaths({ pilotHome: home, projectKey: projectRoot });
  assert.deepEqual((await readFile(cronRunEventsPath(paths, original.runId), 'utf8')).trim().split('\n').map(line => JSON.parse(line)), original.native);
  const before = await snapshot(paths.projectDir);
  const model = new ChainModel(async function* () { assert.fail('Read invoked a model'); });
  let acquisitions = 0;
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { acquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  try {
    await local.ready;
    const bootAcquisitions = acquisitions;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-saved-cron-wire' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' });
    assert.ok((await transport.connect()).capabilities.includes('entities_query_v2'));
    const entities = experimentalEntities(transport);
    const query = { projectId: projectRoot, sessionId: original.sessionId, sourceId: 'cron.store', entityType: 'cron.run', operationId: original.runId, limit: 100 };
    const page = await entities.query(query);
    assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
    assert.equal(page.records.length, 1);
    const record = page.records[0], nativeRun = original.runs[0];
    assert.ok(record.eventId.endsWith(':run:' + nativeRun.runId));
    assert.equal(record.timestamp, nativeRun.finishedAt);
    assert.equal(record.data.entityChange.entity.id, nativeRun.runId);
    assert.equal(record.data.entityChange.entity.type, 'cron.run');
    assert.equal(record.data.entityChange.action, 'run.observed');
    assert.equal(record.data.entityChange.phase, 'confirmed');
    assert.equal(record.correlation.operationId, nativeRun.runId);
    assert.equal(record.correlation.sessionId, original.sessionId);
    assert.deepEqual((await entities.query({ ...query, operationId: 'other-original-run' })).records, []);
    assert.deepEqual((await entities.query({ ...query, sessionId: 'cron:other-original-session' })).records, []);
    await assert.rejects(entities.query({ ...query, projectId: join(home, 'foreign') }), { code: 'entity_scope_denied' });
    assert.deepEqual((await entities.query({ ...query, entityType: 'cron.task', operationId: undefined })).records, [],
      'Original once task remains absent after actual producer completion');
    assert.equal(acquisitions, bootAcquisitions); assert.equal(model.requests.length, 0);
    assert.deepEqual(await snapshot(paths.projectDir), before);
    await writeFile(process.env.W5_CRON_WIRE_OBSERVATIONS!, JSON.stringify({ originalRun: nativeRun, page,
      originalDispatches: original.dispatches, originalReleases: original.releases, modelRequests: model.requests.length,
      additionalModelAcquisitions: acquisitions - bootAcquisitions, storeReadOnly: true,
      nativeIdentityRewritten: false, producerRerun: false }, null, 2));
  } finally { transport?.close(); try { await server?.close(); } finally { await local.dispose(); } }
});

