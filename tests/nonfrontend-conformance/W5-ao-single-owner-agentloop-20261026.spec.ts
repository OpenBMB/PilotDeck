import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { ChainModel, requestText, textResponse, toolResponse } from '../sdk/E-phase2-chain-fixture.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 unified original runtime owner survives actual public AgentLoop apply drain', { timeout: 30000 }, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'ao-producer-agentloop-')), projectKey = join(home, 'project');
  await mkdir(projectKey); await mkdir(join(home, 'projects/original'), { recursive: true });
  await writeFile(join(home, 'projects/original/.cwd'), projectKey);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {
      capabilities: { supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 } } } } } } }));
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await writeFile(join(projectKey, 'source.txt'), 'Original source\n'); await writeFile(join(workspace, 'source.txt'), 'Original source\n');
  const content = 'Actual local AO producer apply\n'; await writeFile(join(workspace, 'applied.txt'), content);
  const now = new Date();
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  await storage.cycleStore.addPlan('cycle', 'plan');
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Apply new snapshot file');
  await storage.planStore.upsert({ id: 'plan', title: 'Apply new snapshot file', createdAt: now.toISOString(), status: 'completed',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath, workCycleId: 'cycle' });
  const entered = deferred(), release = deferred();
  const model = new ChainModel(async function* (request, index) {
    if (index === 1) {
      assert.match(requestText(request).join('\n'), /applied\.txt/);
      assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
      assert.equal(existsSync(storage.paths.discoveryLockFile), true);
      entered.resolve(); await release.promise;
      yield* toolResponse('write_file', { file_path: join(projectKey, 'applied.txt'), content });
    } else {
      assert.equal(index, 2); assert.equal(await readFile(join(projectKey, 'applied.txt'), 'utf8'), content);
      yield* textResponse('Applied the original snapshot file.');
    }
  });
  const provider = Object.assign(model, { providerId: 'test' });
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: {}, alwaysOnLogger: { info() {}, warn() {} } });
  const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model, __testModelInvocationProviderFactory: () => [provider] as never,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return 'Local apply'; } }), ...bundle.getInitialGatewayOptions() });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, transport: GatewayTransport | undefined;
  let applying: Promise<any> | undefined, stopping: Promise<unknown> | undefined;
  try {
    await local.ready;
    const root = local.getRootModuleAssemblySnapshot();
    const facade = root.bindings.find(binding => binding.value === local.gateway)!.record;
    bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: local.gateway,
      isProjectBusy: local.isProjectBusy, moduleAssembly: root });
    await bundle.start();
    const before = bundle.getModuleAssemblySnapshot();
    const fallback = before.bindings.find(binding => binding.record.moduleId === 'AlwaysOnControlPort')!;
    const generation = before.bindings.find(binding => binding.value === bundle)!.record;
    assert.ok(fallback.record.requires.some(dependency => dependency.providerId === facade.instanceId && dependency.port === 'AlwaysOnAgentGatewayPort'));
    assert.ok(before.ownership?.some(relation => relation.owner === generation && relation.member === fallback.record));
    const beforeText = JSON.stringify({ records: before.records, ownership: before.ownership });
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-producer-apply' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' }); await transport.connect();
    applying = transport.request('always_on_apply', { projectKey, projectName: 'Original', workCycleId: 'cycle' });
    await Promise.race([entered.promise, applying.then(result => { throw new Error('Apply ended before model: ' + JSON.stringify(result)); })]);
    assert.equal(existsSync(join(projectKey, 'applied.txt')), false);
    const during = bundle.getModuleAssemblySnapshot();
    assert.ok(during.records.includes(fallback.record));
    const stores = during.bindings.filter(binding => binding.record.state.some(state => state.kind === 'authority' && state.source.startsWith(storage.paths.projectDir))
      && !binding.record.owner.startsWith('borrowed;'));
    assert.equal(stores.length, 5);
    for (const binding of stores) {
      assert.ok(during.ownership?.some(relation => relation.owner === generation && relation.member === binding.record));
      assert.ok(binding.record.state.some(state => state.source.startsWith(storage.paths.projectDir)));
    }
    let stopped = false; stopping = bundle.stop(); void stopping.then(() => { stopped = true; });
    await new Promise(done => setImmediate(done)); assert.equal(stopped, false);
    assert.ok(bundle.getModuleAssemblySnapshot().records.includes(fallback.record));
    assert.equal(JSON.stringify({ records: before.records, ownership: before.ownership }), beforeText);
    release.resolve(); const result = await applying; await stopping;
    assert.equal(result.error, undefined); assert.equal(model.requests.length, 2);
    assert.equal(await readFile(join(projectKey, 'applied.txt'), 'utf8'), content);
    assert.equal(await readFile(join(projectKey, 'source.txt'), 'utf8'), 'Original source\n');
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.equal(bundle.getInitialGatewayOptions().sessionOverrides.get(result.sessionKey), undefined);
    assert.equal(bundle.getModuleAssemblySnapshot().records.includes(fallback.record), false);
    const events = (await readFile(storage.paths.eventsFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(events.map(event => event.phase), ['apply_started', 'apply_completed']);
    const parent = events[0].runId;
    assert.equal(result.sessionKey, DiscoveryFire.deriveApplySessionKey(projectKey, parent));
    const run = await transport.request('run_get', { projectKey, sessionKey: result.sessionKey, runId: parent + '.apply' }) as any;
    assert.equal(run.state, 'completed'); assert.equal(run.result.resultType, 'success');
    await writeFile(join(home, 'producer-apply-observations.json'), JSON.stringify({ result, events, run, modelRequests: model.requests.length,
      facade, fallback: fallback.record, stores: stores.map(binding => binding.record), generation,
      oldSnapshotUnchanged: true, stopWaited: true, removedAfterDrain: true,
      boundary: 'Authenticated SDK/native standalone/real Gateway sidecar AgentLoop/write_file/local project effect with original producer metadata;deterministic local model,seed setup,no external provider/full graph certification' }, null, 2));
  } finally {
    release.resolve(); await Promise.allSettled([applying, stopping].filter(Boolean)); transport?.close();
    try { await server?.close(); } finally { await bundle.stop(); await local.dispose(); }
  }
});
