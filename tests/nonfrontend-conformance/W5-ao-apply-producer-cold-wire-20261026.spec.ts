import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/entities.js';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function snapshot(root: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(root, entry.name), info = await stat(path, { bigint: true });
    rows.push({ path, mtime: String(info.mtimeNs), bytes: entry.isFile() ? (await readFile(path)).toString('base64') : null });
    if (entry.isDirectory()) rows.push(...await snapshot(path));
  }
  return rows;
}

test('W5 public AO apply producer drains original native events and cold wire declares unsupported phase mapping', { timeout: 30000 }, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'ao-apply-wire-')), projectRoot = join(home, 'project');
  await mkdir(projectRoot); await mkdir(join(home, 'projects/original'), { recursive: true });
  await writeFile(join(home, 'projects/original/.cwd'), projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey: projectRoot });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await writeFile(join(projectRoot, 'sample.txt'), 'Original project\n');
  await writeFile(join(workspace, 'sample.txt'), 'Original snapshot\n');
  const projectBefore = await readFile(join(projectRoot, 'sample.txt'));
  const now = new Date();
  await storage.cycleStore.create({ runId: 'seed', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.cycleStore.addPlan('cycle', 'plan');
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original apply plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original apply', createdAt: now.toISOString(), status: 'completed',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath, workCycleId: 'cycle' });
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: { ...defaultCronConfig(), enabled: false },
    alwaysOn: { ...defaultAlwaysOnConfig(), projects: { [projectRoot]: { enabled: true } } } },
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  const model = new ChainModel(async function* () { assert.fail('No query model'); });
  let acquisitions = 0;
  const options = { projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => { acquisitions++; return model; },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { assert.fail('No title'); } }) };
  const local = createLocalGateway({ ...options, ...bundle.getInitialGatewayOptions() });
  const entered = deferred(), release = deferred(), submits: any[] = [], closes: string[] = [];
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) {
      submits.push({ runId: input.runId, sessionKey: input.sessionKey, projectKey: input.projectKey });
      assert.ok(input.runId!.endsWith('.apply'));
      assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
      assert.equal(existsSync(storage.paths.discoveryLockFile), true);
      entered.resolve(); await release.promise;
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('Stop drains original apply'); }, async closeSession(input) { closes.push(input.sessionKey); },
  } });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, transport: GatewayTransport | undefined;
  let applying: Promise<unknown> | undefined, stopping: Promise<unknown> | undefined;
  try {
    await local.ready; await bundle.start();
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-ao-apply-wire' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' }); await transport.connect();
    applying = transport.request('always_on_apply', { projectKey: projectRoot, projectName: 'Original', workCycleId: 'cycle' });
    await entered.promise;
    assert.equal(submits.length, 1);
    const parent = submits[0].runId.slice(0, -'.apply'.length);
    assert.equal(submits[0].sessionKey, DiscoveryFire.deriveApplySessionKey(projectRoot, parent));
    let stopped = false; stopping = bundle.stop(); void stopping.then(() => { stopped = true; });
    await new Promise(done => setImmediate(done)); assert.equal(stopped, false); assert.equal(closes.length, 0);
    release.resolve(); const result = await applying as { sessionKey: string; error?: unknown }; await stopping;
    assert.equal(result.error, undefined); assert.equal(result.sessionKey, submits[0].sessionKey);
    assert.deepEqual(closes, [result.sessionKey]); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
    const native = (await readFile(storage.paths.eventsFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(native.map(event => event.phase), ['apply_started', 'apply_completed']);
    assert.ok(native.every(event => event.runId === parent && event.projectKey === projectRoot));
    transport.close(); transport = undefined; await server.close(); server = undefined; await local.dispose();
    const cold = createLocalGateway(options); let coldServer: typeof server, coldTransport: GatewayTransport | undefined;
    try {
      await cold.ready; const bootAcquisitions = acquisitions;
      coldServer = await startGatewayServer({ gateway: cold.gateway, port: 0, token: 'w5-ao-apply-cold' });
      coldTransport = new GatewayTransport({ url: coldServer.wsUrl, token: coldServer.token, clientName: 'test' }); await coldTransport.connect();
      const entities = experimentalEntities(coldTransport), before = await snapshot(storage.paths.projectDir);
      const query = { projectId: projectRoot, sourceId: 'always-on.store', entityType: 'always-on.phase', operationId: parent, limit: 100 };
      const parentPage = await entities.query({ ...query, sessionId: parent });
      assert.equal(parentPage.completeness, 'complete'); assert.equal(parentPage.records.length, 2);
      for (const [index, record] of parentPage.records.entries()) {
        assert.equal(record.eventId, `always-on-store:original:phase:${native[index].eventId}`);
        assert.equal(record.correlation.operationId, parent); assert.equal(record.timestamp, native[index].timestamp);
        assert.equal((record.data.entityChange as any).action, native[index].phase);
      }
      const phasePage = await entities.query({ ...query, sessionId: result.sessionKey });
      assert.equal(phasePage.durability, 'durable'); assert.equal(phasePage.completeness, 'incomplete');
      assert.deepEqual(phasePage.reasons, ['always_on_session_mapping_incomplete']); assert.deepEqual(phasePage.records, []);
      assert.deepEqual(await entities.query({ ...query, sessionId: result.sessionKey }), phasePage);
      assert.deepEqual(await snapshot(storage.paths.projectDir), before);
      assert.equal(submits.length, 1); assert.equal(model.requests.length, 0); assert.equal(acquisitions, bootAcquisitions);
      assert.deepEqual(await readFile(join(projectRoot, 'sample.txt')), projectBefore);
      await writeFile(join(home, 'apply-wire-observations.json'), JSON.stringify({ parent, result, submits, closes, native,
        parentPage, phasePage, stopWaitedForOriginalTurn: true, producerRerun: false, queryReadOnly: true,
        modelRequests: model.requests.length, additionalColdQueryAcquisitions: acquisitions - bootAcquisitions,
        boundary: 'Actual public apply RPC/native lifecycle with controlled turn;parent query exact native events;apply phase mapping explicitly incomplete,not accepted as fully mapped' }, null, 2));
    } finally { coldTransport?.close(); try { await coldServer?.close(); } finally { await cold.dispose(); } }
  } finally {
    release.resolve(); await Promise.allSettled([applying, stopping].filter(Boolean));
    transport?.close(); try { await server?.close(); } finally { await bundle.stop(); await local.dispose(); }
  }
});
