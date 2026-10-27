import './W5-gateway-ao-phase-cold-identity-20261026.spec.js';
import assert from 'node:assert/strict';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

async function snapshot(root: string): Promise<unknown[]> {
  const result: unknown[] = [];
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name), info = await stat(path, { bigint: true });
    result.push({ path, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(path)).toString('base64') : null });
    if (entry.isDirectory()) result.push(...await snapshot(path));
  }
  return result;
}

test('W5 original closed AO producer facts cross actual SDK WebSocket without identity substitution or query writes', { timeout: 30000 }, async () => {
  const out = process.env.W5_ARTIFACT_ROOT!;
  const homes = (await readdir(out)).filter(name => name.startsWith('ao-phase-cold-'));
  assert.equal(homes.length, 1, 'Imported unchanged producer must finish before wire-only assertion');
  const home = join(out, homes[0]), projectRoot = join(home, 'project');
  const original = JSON.parse(await readFile(join(home, 'identity-observations.json'), 'utf8'));
  assert.equal(original.dispatches, 2); assert.equal(original.closes.length, 2);
  assert.deepEqual(original.submits.map((input: any) => input.sessionKey), [
    DiscoveryFire.deriveExecutionSessionKey(projectRoot, original.parent),
    DiscoveryFire.deriveReportSessionKey(projectRoot, original.parent),
  ]);
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: projectRoot });
  const originalNative = await readFile(paths.eventsFile, 'utf8');
  assert.deepEqual(originalNative.trim().split('\n').map(line => JSON.parse(line)), original.native);
  assert.ok(original.native.some((event: any) => event.phase === 'execution_started'));
  assert.ok(original.native.some((event: any) => event.phase === 'report_started'));
  const before = await snapshot(paths.projectDir);
  let modelAcquisitions = 0;
  const model = new ChainModel(async function* () { assert.fail('Durable wire read invoked a model'); });
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { modelAcquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('Durable wire read generated a title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  const pages = [];
  try {
    await local.ready;
    const bootModelAcquisitions = modelAcquisitions;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-original-ao-durable-wire' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' });
    assert.ok((await transport.connect()).capabilities.includes('entities_query_v2'));
    const entities = experimentalEntities(transport);
    for (const { sessionKey } of original.submits) {
      const query = { projectId: projectRoot, sessionId: sessionKey, sourceId: 'always-on.store', entityType: 'always-on.phase', limit: 100 };
      const page = await entities.query(query);
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
      assert.equal(page.records.length, original.native.length);
      assert.equal(new Set(page.records.map(record => record.eventId)).size, original.native.length);
      for (const record of page.records) {
        const native = original.native.find((event: any) => record.eventId.endsWith(':phase:' + event.eventId));
        assert.ok(native);
        assert.equal(record.data.entityChange.entity.id, original.parent);
        assert.equal(record.data.entityChange.action, native.phase);
        assert.equal(record.timestamp, native.timestamp);
        assert.equal(record.correlation.operationId, original.parent);
        assert.equal(record.correlation.sessionId, sessionKey.replaceAll(projectRoot, '[project]'));
        assert.equal(record.correlation.projectId, undefined);
      }
      assert.deepEqual((await entities.query({ ...query, operationId: original.parent })).records, page.records);
      await assert.rejects(entities.query({ ...query, projectId: join(home, 'foreign') }), { code: 'entity_scope_denied' });
      const missing = await entities.query({ ...query, sessionId: DiscoveryFire.deriveExecutionSessionKey(projectRoot, 'missing-parent') });
      assert.equal(missing.completeness, 'incomplete'); assert.deepEqual(missing.reasons, ['always_on_session_mapping_incomplete']);
      assert.deepEqual(missing.records, []);
      pages.push({ sessionKey, page, missing });
    }
    assert.deepEqual(await snapshot(paths.projectDir), before);
    assert.equal(modelAcquisitions, bootModelAcquisitions); assert.equal(model.requests.length, 0);
    await writeFile(join(home, 'producer-wire-observations.json'), JSON.stringify({ parent: original.parent,
      originalDispatches: original.dispatches, originalCloses: original.closes, nativeEvents: original.native.length,
      pages, bootModelAcquisitions, modelAcquisitions, modelRequests: model.requests.length, storeReadOnly: true,
      boundary: 'Unchanged actual producer test then fresh actual GatewayServer/SDK loopback in same process;deterministic producer turn facade;no provider/AgentLoop/process restart acceptance' }, null, 2));
  } finally {
    transport?.close();
    try { await server?.close(); } finally { await local.dispose(); }
  }
});
