import assert from 'node:assert/strict';
import { readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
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

test('W5 actual AO phase sessions retain mapping/source gap reasons over SDK wire and restore original identities', { timeout: 30000 }, async () => {
  const home = process.env.W5_AO_SAVED_HOME!;
  const original = JSON.parse(await readFile(join(home, 'identity-observations.json'), 'utf8'));
  const projectRoot = join(home, 'project');
  // The saved original project identity is retained in the native events and phase session keys.
  const nativeProject = original.native[0].projectKey;
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: nativeProject });
  const file = paths.eventsFile, native = await readFile(file);
  assert.equal(original.dispatches, 2); assert.equal(original.closes.length, 2);
  const model = new ChainModel(async function* () { assert.fail('No query model'); });
  let acquisitions = 0;
  const local = createLocalGateway({ projectRoot: nativeProject, fallbackProjectRoot: nativeProject, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { acquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  const observations: unknown[] = [];
  try {
    await local.ready; const bootAcquisitions = acquisitions;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-ao-event-gap-wire' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' });
    await transport.connect(); const entities = experimentalEntities(transport);
    const queries = original.submits.map((s: any) => ({ projectId: nativeProject, sessionId: s.sessionKey,
      sourceId: 'always-on.store', entityType: 'always-on.phase', operationId: original.parent, limit: 100 }));
    const baselines = [];
    for (const query of queries) {
      const before = await snapshot(paths.projectDir), baseline = await entities.query(query);
      assert.equal(baseline.completeness, 'complete'); assert.equal(baseline.records.length, 6);
      assert.deepEqual((await entities.query({ ...query, sourceId: undefined })).records, baseline.records);
      const limited = await entities.query({ ...query, limit: 2 });
      assert.equal(limited.durability, 'durable'); assert.equal(limited.completeness, 'incomplete');
      assert.deepEqual(limited.reasons, ['always_on_history_limit']); assert.deepEqual(limited.records, baseline.records.slice(0, 2));
      assert.equal(limited.nextCursor, undefined); baselines.push(baseline);
      assert.deepEqual(await snapshot(paths.projectDir), before);
    }
    for (const [name, damaged, reason] of [
      ['missing', null, 'always_on_session_mapping_incomplete'],
      ['empty', Buffer.from(''), 'always_on_session_mapping_incomplete'],
      ['unterminated', native.subarray(0, native.length - 1), 'always_on_source_incomplete'],
      ['malformed', Buffer.concat([native, Buffer.from('{broken}\n')]), 'always_on_source_incomplete'],
    ] as const) {
      if (damaged === null) await unlink(file); else await writeFile(file, damaged);
      const before = await snapshot(paths.projectDir), pages = [];
      for (const query of queries) {
        const page = await entities.query(query);
        assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'incomplete');
        assert.deepEqual(page.reasons, [reason]); assert.deepEqual(page.records, []);
        assert.equal(page.sourceId, 'always-on.store'); pages.push(page);
        assert.deepEqual(await entities.query(query), page);
      }
      assert.deepEqual(await snapshot(paths.projectDir), before, 'Queries must not repair mapping/source facts');
      observations.push({ case: name, pages, queryReadOnly: true });
      await writeFile(file, native);
      const restoredBefore = await snapshot(paths.projectDir);
      for (const [i, query] of queries.entries()) assert.deepEqual(await entities.query(query), baselines[i]);
      assert.deepEqual(await snapshot(paths.projectDir), restoredBefore);
    }
    assert.equal(acquisitions, bootAcquisitions); assert.equal(model.requests.length, 0);
    await writeFile(process.env.W5_AO_WIRE_OBSERVATIONS!, JSON.stringify({ parent: original.parent, nativeProject, projectRoot,
      baselines, observations, originalDispatches: original.dispatches, originalCloses: original.closes,
      modelRequests: model.requests.length, additionalModelAcquisitions: acquisitions - bootAcquisitions,
      producerRerun: false, nativeIdentityRewritten: false }, null, 2));
  } finally {
    await writeFile(file, native);
    transport?.close(); try { await server?.close(); } finally { await local.dispose(); }
  }
});

