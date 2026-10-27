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
    const file = join(root, entry.name), info = await stat(file, { bigint: true });
    rows.push({ file, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(file)).toString('base64') : null });
    if (entry.isDirectory()) rows.push(...await snapshot(file));
  }
  return rows;
}

test('W5 saved real timer phase wire declares discovery/workspace mapping gaps and retains original duplicate-ID projection limit', { timeout: 30000 }, async () => {
  const home = process.env.W5_AO_SAVED_HOME!;
  const original = JSON.parse(await readFile(process.env.W5_AO_TIMER_REQUESTS!, 'utf8'));
  const projectRoot = original.nativeProject;
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: projectRoot });
  const native = (await readFile(paths.eventsFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.equal(native.length, 9);
  assert.ok(native.every(event => event.projectKey === projectRoot && event.runId === 'timer-parent'));
  assert.deepEqual(native.map(event => event.phase), ['discovery_started', 'plan_produced', 'workspace_started',
    'workspace_ready', 'execution_started', 'execution_completed', 'report_started', 'report_produced', 'run_completed']);
  assert.equal(new Set(native.map(event => event.eventId)).size, 1, 'Original repeated-ID fixture limitation retained');
  const model = new ChainModel(async function* () { assert.fail('No cold query model'); });
  let acquisitions = 0;
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: process.env.W5_AO_QUERY_CONFIG!, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { acquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, transport: GatewayTransport | undefined;
  try {
    await local.ready; const bootAcquisitions = acquisitions;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-ao-timer-cold' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' }); await transport.connect();
    const entities = experimentalEntities(transport), before = await snapshot(paths.projectDir);
    const query = { projectId: projectRoot, sourceId: 'always-on.store', entityType: 'always-on.phase', operationId: 'timer-parent', limit: 100 };
    const parentPage = await entities.query({ ...query, sessionId: 'timer-parent' });
    assert.equal(parentPage.durability, 'durable'); assert.equal(parentPage.completeness, 'complete');
    assert.equal(parentPage.records.length, 1, 'Original fixture repeated ID/sequence collapses at public projection');
    const projectedNative = [native.at(-1)!];
    for (const [index, record] of parentPage.records.entries()) {
      assert.equal(record.eventId, `always-on-store:${paths.projectId}:phase:${projectedNative[index].eventId}`);
      assert.equal(record.timestamp, projectedNative[index].timestamp); assert.equal(record.correlation.operationId, 'timer-parent');
      assert.equal((record.data.entityChange as any).action, projectedNative[index].phase);
    }
    const pages = [];
    for (const request of original.requests) {
      const page = await entities.query({ ...query, sessionId: request.sessionKey });
      assert.equal(page.durability, 'durable');
      if (request.runId.endsWith('.discovery') || request.runId.endsWith('.workspace')) {
        assert.equal(page.completeness, 'incomplete');
        assert.deepEqual(page.reasons, ['always_on_session_mapping_incomplete']); assert.deepEqual(page.records, []);
      } else {
        assert.equal(page.completeness, 'complete'); assert.deepEqual(page.records.map(record => record.eventId), parentPage.records.map(record => record.eventId));
        assert.deepEqual(page.records.map(record => (record.data.entityChange as any).action), ['run_completed']);
      }
      assert.deepEqual(await entities.query({ ...query, sessionId: request.sessionKey }), page);
      pages.push({ ...request, page });
    }
    assert.deepEqual(await snapshot(paths.projectDir), before);
    assert.equal(acquisitions, bootAcquisitions); assert.equal(model.requests.length, 0);
    await writeFile(process.env.W5_AO_WIRE_OBSERVATIONS!, JSON.stringify({ parentPage, pages, native,
      queryReadOnly: true, producerRerun: false, nativeIdentityRewritten: false, modelRequests: model.requests.length,
      additionalQueryAcquisitions: acquisitions - bootAcquisitions,
      boundary: 'Original timer saved native nine rows collapse to one repeated-ID/sequence public record;discovery/workspace explicit mapping gaps;no nine-fact preservation or uniqueness claim' }, null, 2));
  } finally { transport?.close(); try { await server?.close(); } finally { await local.dispose(); } }
});
