import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 2950 actual Gateway native Always-On apply abort retains original phase and cold uncertainty without replay', async () => {
  const home: string = await mkdtemp(join(root!, 'ao-gateway-controls-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const localOptions = { projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot, permissionMode: 'bypassPermissions' as const,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) };
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey: projectRoot }), now = new Date();
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
  const planFilePath = await storage.planStore.writePlanMarkdown('unrelated', '# Original unrelated plan');
  await storage.planStore.upsert({ id: 'unrelated', title: 'Original unrelated', createdAt: now.toISOString(), status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'local', sourceRunId: 'seed', planFilePath });
  const config = { alwaysOn: { ...defaultAlwaysOnConfig(), projects: { [projectRoot]: { enabled: true } } } };
  const automation = new ProjectAutomationBundle({ pilotHome: home, config, alwaysOnLogger: { info() {}, warn() {} } });
  const initial = automation.getInitialGatewayOptions(), local = createLocalGateway({ ...localOptions, ...initial });
  assert.ok(local.gateway.alwaysOnApply); assert.ok(local.gateway.alwaysOnAbort);
  const entered = deferred(), release = deferred(), abortEntered = deferred(), abortRelease = deferred(), closeEntered = deferred(), closeRelease = deferred();
  const requests: { sessionKey: string; runId?: string }[] = [], aborts: unknown[] = [], closes: string[] = [];
  automation.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) { requests.push(input); entered.resolve(); await release.promise;
      yield { type: 'error', code: 'result_unknown', recoverable: false, message: 'Controlled original apply result is unknown' }; },
    async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; },
    async closeSession(input) { closes.push(input.sessionKey); closeEntered.resolve(); await closeRelease.promise; },
  } });
  const input = { projectKey: projectRoot, workCycleId: 'cycle', projectName: 'Original' };
  let applying: ReturnType<NonNullable<typeof local.gateway.alwaysOnApply>> | undefined;
  let aborting: ReturnType<NonNullable<typeof local.gateway.alwaysOnAbort>> | undefined;
  let stopping: Promise<void> | undefined;
  let finalCycle: Buffer | undefined, finalPlans: Buffer | undefined;
  try {
    await local.ready; await automation.start();
    assert.equal((await local.gateway.alwaysOnAbort({ projectKey: projectRoot, sessionKey: 'foreign-session' })).error?.code, 'session_not_active');
    applying = local.gateway.alwaysOnApply(input); await entered.promise; assert.equal(requests.length, 1);
    const request = requests[0]; assert.ok(request.runId); assert.ok(request.runId.endsWith('.apply')); const parentRunId = request.runId.slice(0, -6);
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown', 'Native uncertainty commits before public apply dispatch');
    assert.equal(JSON.parse(await readFile(storage.paths.discoveryLockFile, 'utf8')).runId, parentRunId);
    assert.ok(initial.sessionOverrides.get(request.sessionKey));
    let applySettled = false; void applying.then(() => { applySettled = true; });
    aborting = local.gateway.alwaysOnAbort({ projectKey: projectRoot, sessionKey: request.sessionKey, reason: 'original public abort' });
    await abortEntered.promise; assert.deepEqual(aborts, [{ sessionKey: request.sessionKey, runId: request.runId, reason: 'original public abort' }]);
    let stopped = false; stopping = automation.stop().then(() => { stopped = true; });
    release.resolve(); await closeEntered.promise; assert.equal(applySettled, false); assert.equal(stopped, false);
    assert.equal(initial.sessionOverrides.get(request.sessionKey), undefined);
    closeRelease.resolve(); const applied = await applying;
    assert.equal(applied.sessionKey, request.sessionKey); assert.equal(applied.error?.code, 'result_unknown');
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false, 'Native bundle stop retains admitted public abort');
    abortRelease.resolve(); assert.deepEqual(await aborting, { aborted: true, sessionKey: request.sessionKey, runId: parentRunId });
    await stopping; assert.deepEqual(closes, [request.sessionKey]); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
    finalCycle = await readFile(storage.paths.cycleIndexFile); finalPlans = await readFile(storage.paths.planIndexFile);
  } finally {
    release.resolve(); closeRelease.resolve(); abortRelease.resolve();
    await Promise.allSettled([...(applying ? [applying] : []), ...(aborting ? [aborting] : [])]);
    if (stopping) await stopping; await automation.stop(); await local.dispose();
  }
  const coldAutomation = new ProjectAutomationBundle({ pilotHome: home, config, alwaysOnLogger: { info() {}, warn() {} } });
  const cold = createLocalGateway({ ...localOptions, ...coldAutomation.getInitialGatewayOptions() }); assert.ok(cold.gateway.alwaysOnApply);
  coldAutomation.attach({ updateSubsystems: cold.updateSubsystems, agentGateway: { async *submitTurn() { assert.fail('Unknown original apply must not replay'); },
    async abortTurn() { assert.fail('No cold abort'); }, async closeSession() { assert.fail('No cold session'); } } });
  try {
    await cold.ready; await coldAutomation.start(); assert.equal((await cold.gateway.alwaysOnApply(input)).error?.code, 'result_unknown');
    assert.deepEqual(await readFile(storage.paths.cycleIndexFile), finalCycle); assert.deepEqual(await readFile(storage.paths.planIndexFile), finalPlans);
    assert.equal(requests.length, 1); assert.equal(aborts.length, 1); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
  } finally { await coldAutomation.stop(); await cold.dispose(); }
});
