import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { GatewayTransport } from '../../packages/sdk/src/transport.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { ChainModel, requestText, textResponse, toolResponse } from '../sdk/E-phase2-chain-fixture.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

const standalone = process.env.W5_AO_STANDALONE === '1';
test(`W5 authenticated public AO ${standalone ? 'disabled standalone' : 'enabled Manager'} apply drains actual sidecar AgentLoop write tool into original local project`, { timeout: 30000 }, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'ao-real-apply-')), projectKey = join(home, 'project');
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
  const content = 'Actual local AO apply tool result\n'; await writeFile(join(workspace, 'applied.txt'), content);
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
      assert.ok(request.tools?.some(tool => tool.name === 'write_file'));
      yield* toolResponse('write_file', { file_path: join(projectKey, 'applied.txt'), content });
    } else {
      assert.equal(index, 2); assert.equal(await readFile(join(projectKey, 'applied.txt'), 'utf8'), content);
      yield* textResponse('Applied the original snapshot file.');
    }
  });
  const provider = Object.assign(model, { providerId: 'test' });
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: { ...defaultCronConfig(), enabled: false },
    alwaysOn: { ...defaultAlwaysOnConfig(), enabled: !standalone, projects: standalone ? {} : { [projectKey]: { enabled: true } } } },
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model, __testModelInvocationProviderFactory: () => [provider] as never,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return 'Local apply'; } }), ...bundle.getInitialGatewayOptions() });
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: local.gateway, isProjectBusy: local.isProjectBusy });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, transport: GatewayTransport | undefined;
  let applying: Promise<any> | undefined, stopping: Promise<unknown> | undefined;
  try {
    await local.ready; await bundle.start();
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w5-actual-apply' });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token, clientName: 'test' }); await transport.connect();
    applying = transport.request('always_on_apply', { projectKey, projectName: 'Original', workCycleId: 'cycle' });
    await Promise.race([entered.promise, applying.then(result => { throw new Error('Apply ended before model: ' + JSON.stringify(result)); })]);
    assert.equal(model.requests.length, 1); assert.equal(existsSync(join(projectKey, 'applied.txt')), false);
    let stopped = false; stopping = bundle.stop(); void stopping.then(() => { stopped = true; });
    await new Promise(done => setImmediate(done)); assert.equal(stopped, false);
    release.resolve(); const result = await applying; await stopping;
    assert.equal(result.error, undefined); assert.equal(model.requests.length, 2);
    assert.equal(await readFile(join(projectKey, 'applied.txt'), 'utf8'), content);
    assert.equal(await readFile(join(projectKey, 'source.txt'), 'utf8'), 'Original source\n');
    assert.equal(await readFile(join(workspace, 'applied.txt'), 'utf8'), content);
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.equal(bundle.getInitialGatewayOptions().sessionOverrides.get(result.sessionKey), undefined);
    const native = (await readFile(storage.paths.eventsFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(native.map(event => event.phase), ['apply_started', 'apply_completed']);
    const parent = native[0].runId;
    assert.equal(result.sessionKey, DiscoveryFire.deriveApplySessionKey(projectKey, parent));
    assert.ok(native.every(event => event.projectKey === projectKey && event.runId === parent));
    const run = await transport.request('run_get', { projectKey, sessionKey: result.sessionKey, runId: parent + '.apply' }) as any;
    assert.equal(run.state, 'completed'); assert.equal((run.result as any).resultType, 'success');
    await writeFile(join(home, 'actual-apply-observations.json'), JSON.stringify({ standalone, result, native, run, modelRequests: model.requests.length,
      actualFile: join(projectKey, 'applied.txt'), content, stopWaitedForOriginalModel: true,
      boundary: `Actual authenticated apply RPC/${standalone ? 'disabled native standalone fallback' : 'Manager'}/native lock/stdio sidecar/AgentLoop/write_file/project effect;deterministic host model,no external provider;seed plan/cycle/workspace;no final union or phase-query mapping acceptance` }, null, 2));
  } finally {
    release.resolve(); await Promise.allSettled([applying, stopping].filter(Boolean)); transport?.close();
    try { await server?.close(); } finally { await bundle.stop(); await local.dispose(); }
  }
});
