import assert from 'node:assert/strict';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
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

test('W5 saved actual AO lifecycle state retains creation scope and original identities over public SDK wire', { timeout: 30000 }, async () => {
  const home = process.env.W5_AO_SAVED_HOME!;
  const original = JSON.parse(await readFile(join(home, 'identity-observations.json'), 'utf8'));
  const nativeProject = original.native[0].projectKey;
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: nativeProject });
  const plans = JSON.parse(await readFile(paths.planIndexFile, 'utf8')).plans;
  const cycles = JSON.parse(await readFile(paths.cycleIndexFile, 'utf8')).cycles;
  assert.equal(plans.length, 1); assert.equal(cycles.length, 1);
  const plan = plans[0], cycle = cycles[0];
  assert.equal(plan.sourceRunId, 'seed'); assert.equal(cycle.createdByRunId, 'seed');
  assert.equal(plan.status, 'completed_no_report'); assert.equal(cycle.status, 'active');
  assert.equal(plan.workCycleId, cycle.id); assert.deepEqual(cycle.planIds, [plan.id]);
  assert.ok(original.native.some((event: any) => event.runId === original.parent && event.planId === plan.id));
  const model = new ChainModel(async function* () { assert.fail('No query model'); });
  let acquisitions = 0;
  const local = createLocalGateway({ projectRoot: nativeProject, fallbackProjectRoot: nativeProject, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { acquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  try {
    await local.ready; const bootAcquisitions = acquisitions;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-ao-native-state-wire' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' });
    await transport.connect(); const entities = experimentalEntities(transport);
    const before = await snapshot(paths.projectDir), observations = [];
    for (const [type, state] of [['always-on.plan', plan], ['always-on.cycle', cycle]] as const) {
      const query = { projectId: nativeProject, sessionId: 'seed', sourceId: 'always-on.store', entityType: type, limit: 100 };
      const page = await entities.query(query);
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete');
      assert.deepEqual(page.reasons, []); assert.equal(page.records.length, 1);
      const record = page.records[0], change = record.data.entityChange as any;
      assert.equal(record.eventId, `always-on-store:original:${type}:${state.id}`);
      assert.equal(record.timestamp, state.createdAt);
      assert.equal(record.correlation.sessionId, 'seed'); assert.equal(record.correlation.operationId, state.id);
      assert.deepEqual(change.entity, { type, id: state.id, owner: 'always-on', scope: 'authorized-session' });
      assert.equal(change.action, state.status); assert.equal(change.phase, 'confirmed');
      assert.deepEqual(await entities.query(query), page);
      assert.deepEqual((await entities.query({ ...query, sourceId: undefined })).records, page.records);
      assert.deepEqual((await entities.query({ ...query, entityId: state.id, operationId: state.id })).records, page.records);
      assert.deepEqual((await entities.query({ ...query, entityId: 'foreign' })).records, []);
      assert.deepEqual((await entities.query({ ...query, operationId: original.parent })).records, []);
      // Creation ownership remains seed even though this later execution changed plan state.
      for (const submit of original.submits) {
        const phaseScoped = await entities.query({ ...query, sessionId: submit.sessionKey });
        assert.equal(phaseScoped.completeness, 'complete'); assert.deepEqual(phaseScoped.records, []);
      }
      await assert.rejects(entities.query({ ...query, projectId: join(home, 'foreign') }), { code: 'entity_scope_denied' });
      observations.push({ type, stateId: state.id, creationRunId: 'seed', page });
    }
    const all = await entities.query({ projectId: nativeProject, sessionId: 'seed', sourceId: 'always-on.store', limit: 100 });
    assert.equal(all.completeness, 'complete'); assert.equal(all.records.length, 2);
    assert.deepEqual(await snapshot(paths.projectDir), before);
    assert.equal(acquisitions, bootAcquisitions); assert.equal(model.requests.length, 0);
    await writeFile(process.env.W5_AO_WIRE_OBSERVATIONS!, JSON.stringify({ nativeProject, parent: original.parent,
      observations, all, readOnly: true, producerRerun: false, nativeIdentityRewritten: false,
      modelRequests: model.requests.length, additionalModelAcquisitions: acquisitions - bootAcquisitions,
      limit: 'Creation-scoped state snapshots only;no assertion that rerun-reference implies creation ownership or state transition history' }, null, 2));
  } finally { transport?.close(); try { await server?.close(); } finally { await local.dispose(); } }
});
