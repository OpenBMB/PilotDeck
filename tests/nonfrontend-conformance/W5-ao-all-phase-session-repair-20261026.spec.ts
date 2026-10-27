import assert from 'node:assert/strict';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnEntitySource } from '../../src/always-on/storage/AlwaysOnEntitySource.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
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

test('W5 original saved timer/apply phase sessions must map original admission facts over SDK wire', { timeout: 30000 }, async () => {
  const cases = JSON.parse(await readFile(process.env.W5_AO_ALL_PHASE_CASES!, 'utf8')), observations = [];
  for (const original of cases) {
    const { home, projectKey, parent, sessions } = original;
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const native = (await readFile(paths.eventsFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    const model = new ChainModel(async function* () { assert.fail('No model in saved-fact query'); });
    const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
      env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: process.env.W5_AO_QUERY_CONFIG!, PILOTDECK_TELEMETRY_ENABLED: '0' },
      __testModelFactory: () => model, sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
    let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, transport: GatewayTransport | undefined;
    try {
      await local.ready; server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-all-phase' });
      transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' }); await transport.connect();
      const entities = experimentalEntities(transport), before = await snapshot(paths.projectDir);
      const query = { projectId: projectKey, operationId: parent, sourceId: 'always-on.store', entityType: 'always-on.phase', limit: 100 };
      const parentPage = await entities.query({ ...query, sessionId: parent });
      const projected = [...new Map(native.map(event => [event.eventId, event])).values()] as any[];
      assert.equal(parentPage.records.length, projected.length);
      const pages = [];
      for (const sessionId of sessions) {
        const page = await entities.query({ ...query, sessionId });
        assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
        assert.deepEqual(page.records.map(record => [record.eventId, record.timestamp, record.correlation.operationId, (record.data.entityChange as any).action]),
          parentPage.records.map(record => [record.eventId, record.timestamp, record.correlation.operationId, (record.data.entityChange as any).action]));
        assert.deepEqual(await entities.query({ ...query, sessionId }), page); pages.push({ sessionId, page });
      }
      for (const derive of [DiscoveryFire.deriveDiscoverySessionKey, DiscoveryFire.deriveWorkspaceSessionKey,
        DiscoveryFire.deriveExecutionSessionKey, DiscoveryFire.deriveReportSessionKey, DiscoveryFire.deriveApplySessionKey]) {
        const missing = await entities.query({ ...query, sessionId: derive(projectKey, 'missing-parent') });
        assert.equal(missing.completeness, 'incomplete'); assert.deepEqual(missing.reasons, ['always_on_session_mapping_incomplete']);
        assert.deepEqual(missing.records, []);
      }
      assert.deepEqual(await snapshot(paths.projectDir), before); assert.equal(model.requests.length, 0);
      observations.push({ name: original.name, nativeRows: native.length, projectedRows: parentPage.records.length, parentPage, pages, queryReadOnly: true });
    } finally { transport?.close(); try { await server?.close(); } finally { await local.dispose(); } }
  }
  await writeFile(process.env.W5_AO_ALL_PHASE_OBSERVATIONS!, JSON.stringify(observations, null, 2));
});

test('W5 all five forward mappings require exact local phase admission without inverse parsing', async () => {
  const original = JSON.parse(await readFile(process.env.W5_AO_ALL_PHASE_CASES!, 'utf8'))[0];
  const paths = resolveAlwaysOnPaths({ pilotHome: original.home, projectKey: original.projectKey });
  const file = paths.eventsFile, saved = await readFile(file), projectKey = original.projectKey;
  const variants = [['discovery_started', DiscoveryFire.deriveDiscoverySessionKey], ['workspace_started', DiscoveryFire.deriveWorkspaceSessionKey],
    ['execution_started', DiscoveryFire.deriveExecutionSessionKey], ['report_started', DiscoveryFire.deriveReportSessionKey], ['apply_started', DiscoveryFire.deriveApplySessionKey]] as const;
  try {
    for (const [phase, derive] of variants) {
      const parent = 'parent:run=embedded', sessionId = derive(projectKey, parent), scope = { projectId: projectKey, sessionId };
      const event = { schemaVersion: 1, eventId: phase, phase, runId: parent, projectKey, timestamp: '2026-10-26T00:00:00Z' };
      await writeFile(file, JSON.stringify(event) + '\n');
      const read = () => createAlwaysOnEntitySource({ paths, scope }).read({ scope, limit: 100 });
      const page = await read(); assert.equal(page.records.length, 1); assert.equal(page.records[0].correlation.operationId, parent);
      assert.equal(page.records[0].correlation.sessionId, sessionId);
      await writeFile(file, JSON.stringify({ ...event, projectKey: projectKey + '/foreign' }) + '\n');
      const foreign = await read(); assert.equal(foreign.completeness, 'incomplete'); assert.deepEqual(foreign.records, []);
      await writeFile(file, JSON.stringify({ ...event, phase: 'run_completed' }) + '\n');
      const noAdmission = await read(); assert.equal(noAdmission.completeness, 'incomplete'); assert.deepEqual(noAdmission.records, []);
    }
  } finally { await writeFile(file, saved); }
});
