import assert from 'node:assert/strict';
import { readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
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

test('W5 original Cron event wire reports source loss/truncation and explicit restoration without effects or query writes', { timeout: 30000 }, async () => {
  const home = process.env.W5_CRON_SAVED_HOME!;
  const original = JSON.parse(await readFile(join(home, 'event-query-observations.json'), 'utf8'));
  const projectRoot = original.runs[0].projectKey;
  const paths = resolveCronPaths({ pilotHome: home, projectKey: projectRoot });
  const file = cronRunEventsPath(paths, original.runId), native = await readFile(file);
  const model = new ChainModel(async function* () { assert.fail('Query invoked model'); });
  let acquisitions = 0;
  const local = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { acquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  const observations: unknown[] = [];
  try {
    await local.ready; const bootAcquisitions = acquisitions;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-cron-event-gap-wire' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' });
    await transport.connect(); const entities = experimentalEntities(transport);
    const query = { projectId: projectRoot, sessionId: original.sessionId, sourceId: 'cron.store',
      entityType: 'cron.run.event', operationId: original.runId, limit: 100 };
    const before = await snapshot(paths.projectDir);
    const baseline = await entities.query(query);
    assert.equal(baseline.completeness, 'complete'); assert.equal(baseline.records.length, 2);
    assert.deepEqual((await entities.query({ ...query, sourceId: undefined })).records, baseline.records,
      'Only exact typed native source is selected without requiring caller source substitution');
    assert.deepEqual(await snapshot(paths.projectDir), before);
    const limited = await entities.query({ ...query, limit: 1 });
    assert.equal(limited.durability, 'durable'); assert.equal(limited.completeness, 'incomplete');
    assert.deepEqual(limited.reasons, ['cron_history_limit']); assert.equal(limited.records.length, 1);
    assert.equal(limited.nextCursor, undefined); assert.deepEqual(limited.records, baseline.records.slice(0, 1));
    observations.push({ case: 'page-limit', page: limited });
    for (const [name, damaged] of [
      ['missing', null], ['empty', Buffer.from('')], ['unterminated', native.subarray(0, native.length - 1)],
      ['malformed', Buffer.concat([native, Buffer.from('{broken}\n')])],
      ['wrong-run', Buffer.from(JSON.stringify({ schemaVersion: 1, runId: 'foreign', event: { type: 'turn_started' } }) + '\n')],
    ] as const) {
      if (damaged === null) await unlink(file); else await writeFile(file, damaged);
      const damagedBefore = await snapshot(paths.projectDir);
      const page = await entities.query(query);
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'incomplete');
      assert.deepEqual(page.reasons, ['cron_source_incomplete']); assert.deepEqual(page.records, []);
      assert.equal(page.sourceId, 'cron.store'); assert.ok(page.sources?.includes('cron.store'));
      assert.deepEqual(await entities.query(query), page);
      assert.deepEqual(await snapshot(paths.projectDir), damagedBefore, 'Query must not repair its source');
      const run = await entities.query({ ...query, entityType: 'cron.run' });
      assert.equal(run.completeness, 'complete'); assert.equal(run.records.length, 1);
      observations.push({ case: name, page, runStillQueryable: true, queryReadOnly: true });
      await writeFile(file, native);
      const restoredBefore = await snapshot(paths.projectDir);
      assert.deepEqual(await entities.query(query), baseline, 'Explicit native restoration preserves original stable event IDs');
      assert.deepEqual(await snapshot(paths.projectDir), restoredBefore);
    }
    assert.equal(acquisitions, bootAcquisitions); assert.equal(model.requests.length, 0);
    await writeFile(process.env.W5_CRON_WIRE_OBSERVATIONS!, JSON.stringify({ baseline, observations,
      originalDispatches: original.dispatches, originalReleases: original.releases, producerRerun: false,
      modelRequests: model.requests.length, additionalModelAcquisitions: acquisitions - bootAcquisitions,
      boundary: 'Test-owned private native file mutations only;no automatic recovery or original artifact writes' }, null, 2));
  } finally {
    await writeFile(file, native);
    transport?.close(); try { await server?.close(); } finally { await local.dispose(); }
  }
});

