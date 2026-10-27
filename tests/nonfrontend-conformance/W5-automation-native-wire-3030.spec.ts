import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { GatewayWsClient } from '../../src/gateway/client/GatewayWsClient.js';
import { RemoteGateway } from '../../src/gateway/client/RemoteGateway.js';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 3030 native WebSocket client reaches original Cron revisions and Always-On apply abort uncertainty', async () => {
  const home: string = await mkdtemp(join(root!, 'automation-native-wire-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey: projectRoot });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey: projectRoot, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
  const automation = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig(),
    alwaysOn: { ...defaultAlwaysOnConfig(), projects: { [projectRoot]: { enabled: true } } } },
    cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
  const local = createLocalGateway({ projectRoot, pilotHome: home, fallbackProjectRoot: projectRoot, ...automation.getInitialGatewayOptions(),
    permissionMode: 'bypassPermissions', env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) });
  const entered = deferred(), release = deferred(), abortEntered = deferred(), abortRelease = deferred();
  const requests: { sessionKey: string; runId?: string }[] = [], aborts: unknown[] = [], closes: string[] = [];
  automation.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) { requests.push(input); entered.resolve(); await release.promise;
      yield { type: 'error', code: 'result_unknown', recoverable: false, message: 'Original controlled uncertainty' }; },
    async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; },
    async closeSession(input) { closes.push(input.sessionKey); },
  } });
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  server.on('connection', socket => { new GatewayWsConnection({
    onMessage(handler) { socket.on('message', data => handler(data.toString())); },
    onClose(handler) { socket.on('close', handler); }, sendText(message) { socket.send(message); }, close(code, reason) { socket.close(code, reason); },
  }, { gateway: local.gateway, token: 'local-native-wire', serverVersion: 'local' }); });
  let client: GatewayWsClient | undefined;
  let applying: ReturnType<RemoteGateway['alwaysOnApply']> | undefined, aborting: ReturnType<RemoteGateway['alwaysOnAbort']> | undefined;
  try {
    await once(server, 'listening'); const address = server.address(); assert.ok(address && typeof address === 'object');
    await local.ready; await automation.start();
    client = new GatewayWsClient({ url: `ws://127.0.0.1:${address.port}`, token: 'local-native-wire', clientName: 'test' });
    const hello = await client.connect(); assert.ok(hello.interactionBinding?.connectionId); const remote = new RemoteGateway(client);
    const schedule = { type: 'once' as const, runAt: new Date(Date.now() + 86400000).toISOString() };
    const created = await remote.cronCreate({ projectKey: projectRoot, message: 'Original wire task', schedule }); assert.ok(created.task.revision !== undefined);
    const update = { taskId: created.task.taskId, projectKey: projectRoot, expectedRevision: created.task.revision, message: 'Wire committed', schedule };
    const updated = await remote.cronUpdate(update); assert.equal(updated.updated, true); if (!updated.updated) assert.fail('Expected native update');
    assert.equal(updated.task.revision, created.task.revision + 1); assert.equal(updated.task.sessionKey, created.task.sessionKey);
    assert.deepEqual(await remote.cronUpdate(update), { updated: false, reason: 'conflict' });
    const page = await remote.cronList({ projectKey: projectRoot, includeHistory: true }); assert.deepEqual(page.tasks, [updated.task]);
    assert.equal((await remote.cronDelete({ projectKey: projectRoot, taskId: created.task.taskId })).deleted, true);
    assert.deepEqual((await remote.cronList({ projectKey: projectRoot })).tasks, []);
    assert.equal((await remote.cronStop({ projectKey: projectRoot, taskId: created.task.taskId })).stopped, false);
    assert.deepEqual(await remote.cronRunNow({ projectKey: projectRoot, taskId: created.task.taskId }), { started: false, reason: 'not_found' });
    const input = { projectKey: projectRoot, workCycleId: 'cycle', projectName: 'Original' };
    applying = remote.alwaysOnApply(input); await entered.promise; const request = requests[0]; assert.ok(request.runId?.endsWith('.apply'));
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'result_unknown');
    aborting = remote.alwaysOnAbort({ projectKey: projectRoot, sessionKey: request.sessionKey, reason: 'original wire abort' });
    await abortEntered.promise; assert.deepEqual(aborts, [{ sessionKey: request.sessionKey, runId: request.runId, reason: 'original wire abort' }]);
    let abortSettled = false; void aborting.then(() => { abortSettled = true; });
    release.resolve(); const applied = await applying; assert.equal(applied.sessionKey, request.sessionKey); assert.equal(applied.error?.code, 'result_unknown');
    assert.equal(abortSettled, false); abortRelease.resolve(); const aborted = await aborting;
    assert.equal(aborted.aborted, true); assert.equal(aborted.runId + '.apply', request.runId);
    const bytes = await readFile(storage.paths.cycleIndexFile); assert.equal((await remote.alwaysOnApply(input)).error?.code, 'result_unknown');
    assert.equal((await remote.alwaysOnRerunPlan({ projectKey: projectRoot, planId: 'missing' })).error?.code, 'plan_not_found');
    assert.deepEqual(await readFile(storage.paths.cycleIndexFile), bytes); assert.equal(requests.length, 1); assert.equal(aborts.length, 1);
    assert.deepEqual(closes, [created.task.sessionKey, request.sessionKey]);
  } finally {
    release.resolve(); abortRelease.resolve(); await Promise.allSettled([...(applying ? [applying] : []), ...(aborting ? [aborting] : [])]);
    client?.close(); for (const socket of server.clients) socket.close();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await automation.stop(); await local.dispose();
  }
});
