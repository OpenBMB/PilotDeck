import './W5-cron-producer-event-query-20261026.spec.js';
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

test('W5 original CronFire run events retain native sequence and stable identities over SDK WebSocket', { timeout: 30000 }, async () => {
  const root = process.env.W5_ARTIFACT_ROOT!;
  const homes = (await readdir(root)).filter(name => name.startsWith('cron-event-producer-'));
  assert.equal(homes.length, 1);
  const home = join(root, homes[0]), original = JSON.parse(await readFile(join(home, 'event-query-observations.json'), 'utf8'));
  const projectRoot = original.runs[0].projectKey;
  const model = new ChainModel(async function* () { assert.fail('No query model'); });
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  try {
    await local.ready;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-cron-event-repair-wire' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' }); await transport.connect();
    const entities = experimentalEntities(transport);
    const query = { projectId: projectRoot, sessionId: original.sessionId, sourceId: 'cron.store', entityType: 'cron.run.event', operationId: original.runId, limit: 100 };
    const page = await entities.query(query);
    assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
    assert.equal(page.records.length, original.native.length); assert.equal(page.records.length, 2);
    assert.deepEqual(page.records.map(r => r.data.entityChange.action), original.native.map((r: any) => r.event.type));
    assert.deepEqual(page.records.map(r => r.producerSequence), [1, 2]);
    assert.deepEqual(page.records.map(r => r.data.entityChange.phase), ['started', 'confirmed']);
    for (const record of page.records) {
      assert.equal(record.data.entityChange.entity.id, original.runId);
      assert.equal(record.correlation.operationId, original.runId);
      assert.equal(record.correlation.sessionId, original.sessionId);
      assert.equal(record.correlation.projectId, undefined);
      assert.ok(!JSON.stringify(record).includes(projectRoot));
    }
    assert.deepEqual(page.records.map(r => r.eventId), original.page.records.map((r: any) => r.eventId));
    assert.deepEqual(await entities.query(query), page);
    await assert.rejects(entities.query({ ...query, cursor: 'unsupported' }), { code: 'entity_cursor_unavailable' });
    assert.deepEqual((await entities.query({ ...query, sessionId: 'cron:foreign' })).records, []);
    await assert.rejects(entities.query({ ...query, projectId: join(home, 'foreign') }), { code: 'entity_scope_denied' });
    assert.equal(model.requests.length, 0);
    await writeFile(join(home, 'event-wire-observations.json'), JSON.stringify({ page, invalidWireCursorRefused: true, originalDispatches: original.dispatches,
      originalReleases: original.releases, modelRequests: model.requests.length }, null, 2));
  } finally { transport?.close(); try { await server?.close(); } finally { await local.dispose(); } }
});

