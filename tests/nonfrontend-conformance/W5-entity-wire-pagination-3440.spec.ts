import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { GatewayWsClient } from '../../src/gateway/client/GatewayWsClient.js';
import { RemoteGateway } from '../../src/gateway/client/RemoteGateway.js';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.js';
import { RuntimeEntityStore, type EntityQuery, type EntitySourcePage } from '../../src/agent/runtime/observation/EntityTracking.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 3440 original native producers preserve entity pages and cold cursor refusal over WebSocket', async () => {
  const home = await mkdtemp(join(root!, 'entity-wire-pages-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  await mkdir(join(home, 'projects', 'original'), { recursive: true }); await writeFile(join(home, 'projects', 'original', '.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey: projectRoot });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
  const sink = new RuntimeEntityStore(32);
  const bundle = new ProjectAutomationBundle({ pilotHome: home, entityObservationSink: sink,
    config: { cron: defaultCronConfig(), alwaysOn: { ...defaultAlwaysOnConfig(), projects: { [projectRoot]: { enabled: true } } } },
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  const options = { projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot, permissionMode: 'bypassPermissions' as const,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) };
  const local = createLocalGateway({ ...options, ...bundle.getInitialGatewayOptions(), entityStore: sink });
  const requests: { sessionKey: string; runId?: string }[] = [];
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) { requests.push(input); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() { assert.fail('No abort expected'); }, async closeSession() {},
  } });
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  server.on('connection', socket => { new GatewayWsConnection({
    onMessage(handler) { socket.on('message', data => handler(data.toString())); }, onClose(handler) { socket.on('close', handler); },
    sendText(message) { socket.send(message); }, close(code, reason) { socket.close(code, reason); },
  }, { gateway: local.gateway, token: 'local-entity-pages', serverVersion: 'local' }); });
  let client: GatewayWsClient | undefined;
  try {
    await once(server, 'listening'); const address = server.address(); assert.ok(address && typeof address === 'object');
    await local.ready; await bundle.start();
    client = new GatewayWsClient({ url: `ws://127.0.0.1:${address.port}`, token: 'local-entity-pages', clientName: 'test' });
    await client.connect(); const remote = new RemoteGateway(client);
    const query = async (input: EntityQuery) => await client!.request('entities_query_v2', input) as EntitySourcePage & { sourceId?: string };
    const { task } = await remote.cronCreate({ projectKey: projectRoot, message: 'original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    const update = async (revision: number) => { const result = await remote.cronUpdate({ projectKey: projectRoot, taskId: task.taskId,
      expectedRevision: revision, message: 'revision-' + (revision + 1), schedule: task.schedule }); assert.equal(result.updated, true); };
    await update(0); await update(1);
    const input = { projectId: projectRoot, sessionId: task.sessionKey, entityType: 'cron.task', entityId: task.taskId, sourceId: 'runtime-live', limit: 1 };
    const first = await query(input); assert.ok(first.nextCursor);
    const second = await query({ ...input, cursor: first.nextCursor }); assert.ok(second.nextCursor);
    await update(2);
    const applied = await remote.alwaysOnApply({ projectKey: projectRoot, workCycleId: 'cycle', projectName: 'Original' });
    assert.equal(applied.error, undefined); assert.equal(requests.length, 1);
    const aoInput = { projectId: projectRoot, sessionId: applied.sessionKey, entityType: 'always-on.phase',
      entityId: requests[0].runId!, sourceId: 'runtime-live', limit: 1 };
    const files = [resolveCronPaths({ pilotHome: home, projectKey: projectRoot }).tasksFile, storage.paths.cycleIndexFile];
    const snapshot = async () => Promise.all(files.map(async f => ({ bytes: await readFile(f, 'utf8'), mtime: (await stat(f)).mtimeMs })));
    const before = await snapshot(), records = sink.query(input).records;
    const repeated = await query({ ...input, cursor: first.nextCursor });
    assert.deepEqual({ ...repeated, nextCursor: undefined }, { ...second, nextCursor: undefined });
    const third = await query({ ...input, cursor: second.nextCursor }); assert.equal(third.nextCursor, undefined);
    assert.deepEqual([first, second, third].flatMap(p => p.records.map(r => r.eventId)), records.slice(0, 3).map(r => r.eventId));
    assert.deepEqual([first, second, third].map(p => (p.records[0].data.entityChange as { afterRevision: number }).afterRevision), [0, 1, 2]);
    for (const p of [first, second, third]) { assert.equal(p.sourceId, 'runtime-live'); assert.equal(p.durability, 'memory');
      assert.equal(p.completeness, 'process_local'); assert.ok(p.reasons.includes('memory_history_process_local')); }
    await assert.rejects(query({ ...input, cursor: first.nextCursor, limit: 2 }), e => (e as { code?: string }).code === 'ENTITY_CURSOR_UNAVAILABLE');
    const ao = await query(aoInput); assert.equal(ao.records.length, 1); assert.equal(ao.nextCursor, undefined);
    assert.equal(ao.completeness, 'process_local'); assert.equal(ao.durability, 'memory');
    assert.equal((ao.records[0].data.entityChange as { phase: string }).phase, 'confirmed');
    assert.deepEqual(ao.records.map(r => r.eventId), sink.query(aoInput).records.map(r => r.eventId));
    assert.equal(ao.records[0].correlation.projectId, undefined); assert.equal(ao.records[0].correlation.runId, undefined);
    const cold = createLocalGateway(options);
    try {
      await cold.ready;
      await assert.rejects(cold.gateway.entitiesQueryV2!({ ...input, cursor: first.nextCursor }), e => (e as { code?: string }).code === 'ENTITY_CURSOR_UNAVAILABLE');
      const absent = await cold.gateway.entitiesQueryV2!(aoInput); assert.equal(absent.completeness, 'unavailable'); assert.deepEqual(absent.records, []);
    } finally { await cold.dispose(); }
    assert.deepEqual(await snapshot(), before); assert.deepEqual(sink.query(input).records, records); assert.equal(requests.length, 1);
  } finally {
    client?.close(); for (const socket of server.clients) socket.close();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await bundle.stop(); await local.dispose();
  }
});
