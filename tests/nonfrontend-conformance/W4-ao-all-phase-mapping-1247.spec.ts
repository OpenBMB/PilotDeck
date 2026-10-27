import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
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

async function tree(root: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (const item of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = join(root, item.name), info = await stat(file, { bigint: true });
    rows.push({ file, mtime: String(info.mtimeNs), bytes: item.isFile() ? (await readFile(file)).toString('base64') : null });
    if (item.isDirectory()) rows.push(...await tree(file));
  }
  return rows;
}

test('W4 exact saved phase facts and phase/project admission negatives', { timeout: 30000 }, async () => {
  const cases = JSON.parse(await readFile(process.env.W5_AO_ALL_PHASE_CASES!, 'utf8')), observations = [];
  for (const original of cases) {
    const { home, projectKey, parent, sessions } = original;
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
    const native = (await readFile(paths.eventsFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    const distinct = [...new Map(native.map(event => [event.eventId, event])).values()] as any[];
    const expected = distinct.map(event => [`always-on-store:${paths.projectId}:phase:${event.eventId}`, event.timestamp, parent, event.phase]);
    assert.ok(native.every(event => event.runId === parent && event.projectKey === projectKey));
    assert.equal(native.length, original.name === 'original-timer' ? 9 : 2);
    assert.equal(distinct.length, original.name === 'original-timer' ? 1 : 2);
    if (original.name === 'original-timer') assert.equal(distinct[0].phase, 'run_completed');
    const model = new ChainModel(async function* () { assert.fail('Saved query must not run a model'); });
    const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
      env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: process.env.W5_AO_QUERY_CONFIG!, PILOTDECK_TELEMETRY_ENABLED: '0' },
      __testModelFactory: () => model,
      sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title generation'); } }) });
    let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, transport: GatewayTransport | undefined;
    try {
      await local.ready;
      server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w4-phase' });
      transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' }); await transport.connect();
      const entities = experimentalEntities(transport), before = await tree(paths.projectDir), pages = [];
      for (const sessionId of sessions) {
        const query = { projectId: projectKey, sessionId, operationId: parent, sourceId: 'always-on.store', entityType: 'always-on.phase', limit: 100 };
        const page = await entities.query(query);
        assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
        assert.deepEqual(page.records.map(record => [record.eventId, record.timestamp, record.correlation.operationId, (record.data.entityChange as any).action]), expected);
        assert.ok(page.records.every(record => record.correlation.sessionId === sessionId.replace(projectKey, '[project]')));
        assert.deepEqual(await entities.query(query), page);
        const wrongOperation = await entities.query({ ...query, operationId: 'foreign-parent' });
        assert.deepEqual(wrongOperation.records, []);
        pages.push({ sessionId, page });
      }
      assert.deepEqual(await tree(paths.projectDir), before); assert.equal(model.requests.length, 0);
      observations.push({ name: original.name, nativeRows: native.length, projectedFacts: distinct.length, expected, pages, modelRequests: 0, queryReadOnly: true });
    } finally { transport?.close(); try { await server?.close(); } finally { await local.dispose(); } }
  }

  const projectKey = cases[0].projectKey, paths = resolveAlwaysOnPaths({ pilotHome: process.env.W4_AO_NEGATIVE_HOME!, projectKey });
  await mkdir(paths.projectDir, { recursive: true });
  const variants = [['discovery_started', DiscoveryFire.deriveDiscoverySessionKey], ['workspace_started', DiscoveryFire.deriveWorkspaceSessionKey],
    ['execution_started', DiscoveryFire.deriveExecutionSessionKey], ['report_started', DiscoveryFire.deriveReportSessionKey], ['apply_started', DiscoveryFire.deriveApplySessionKey]] as const;
  const negatives = [];
  for (const [phase, derive] of variants) {
    const parent = 'parent:run=embedded', sessionId = derive(projectKey, parent), scope = { projectId: projectKey, sessionId };
    const source = createAlwaysOnEntitySource({ paths, scope });
    const event = { schemaVersion: 1, eventId: phase, runId: parent, projectKey, phase, timestamp: '2026-10-26T00:00:00Z' };
    const read = async () => { const before = await tree(paths.projectDir), page = await source.read({ scope, entityType: 'always-on.phase', limit: 100 }); assert.deepEqual(await tree(paths.projectDir), before); return page; };
    await writeFile(paths.eventsFile, JSON.stringify(event) + '\n');
    const positive = await read(); assert.equal(positive.records.length, 1); assert.equal(positive.completeness, 'complete');
    assert.equal(positive.records[0].correlation.operationId, parent); assert.equal(positive.records[0].correlation.sessionId, sessionId);
    const wrongStarted = variants.find(([other]) => other !== phase)![0];
    for (const replacement of [{ ...event, phase: wrongStarted }, { ...event, phase: 'run_completed' }, { ...event, projectKey: projectKey + '/foreign' }]) {
      await writeFile(paths.eventsFile, JSON.stringify(replacement) + '\n');
      const page = await read(); assert.deepEqual(page.records, []); assert.equal(page.completeness, 'incomplete');
      assert.deepEqual(page.reasons, ['always_on_session_mapping_incomplete']);
    }
    await writeFile(paths.eventsFile, '');
    const missing = await read(); assert.deepEqual(missing.records, []); assert.equal(missing.completeness, 'incomplete');
    assert.deepEqual(missing.reasons, ['always_on_session_mapping_incomplete']);
    assert.throws(() => createAlwaysOnEntitySource({ paths, scope: { ...scope, projectId: projectKey + '/foreign' } }), /project scope mismatch/);
    await assert.rejects(source.read({ scope: { ...scope, sessionId: 'foreign-session' }, limit: 100 }), /scope mismatch/);
    negatives.push({ phase, sessionId, wrongStarted, missing: true, foreignProject: true, terminalOnly: true, scopeRefused: true });
  }
  await writeFile(process.env.W4_AO_MAPPING_OBSERVATIONS!, JSON.stringify({ observations, negatives }, null, 2));
});
