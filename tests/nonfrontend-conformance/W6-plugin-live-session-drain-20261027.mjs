import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const candidate = process.env.W6_CANDIDATE_ROOT;
const root = process.env.W6_ARTIFACT_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const { createLocalGateway } = await load('cli/createLocalGateway.js');
const { createProjectId } = await load('pilot/index.js');
const { DEFAULT_MODEL_CAPABILITIES } = await load('model/protocol/capabilities.js');
const { recordPluginDeletionParticipantStage, resolvePluginDeletionParticipantDatabase } = await load('cli/PluginDeletionParticipant.js');
const identities = createRequire(import.meta.url)(path.join(candidate, 'ui/server/utils/processIdentity.cjs'));
const { ProjectRuntimeRegistry } = await load('cli/ProjectRuntimeRegistry.js');

test('native plugin deletion drains a real cached session through its original Gateway owner', async () => {
  const home = path.join(root, 'pilot'), projectKey = path.join(home, 'project');
  const managedRoot = path.join(home, 'plugins'), pluginPath = path.join(managedRoot, 'held');
  await fs.mkdir(projectKey, { recursive: true });
  await fs.mkdir(pluginPath, { recursive: true });
  await fs.writeFile(path.join(pluginPath, 'manifest.json'), JSON.stringify({ name: 'held', version: '1.0.0' }));
  await fs.writeFile(path.join(home, 'plugins.json'), JSON.stringify({ held: { enabled: true } }));
  const registration = path.join(home, 'projects', createProjectId(projectKey));
  await fs.mkdir(registration, { recursive: true });
  await fs.writeFile(path.join(registration, '.cwd'), projectKey);
  const config = path.join(projectKey, 'pilotdeck.yaml');
  await fs.writeFile(config, 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
  let providerCalls = 0;
  const model = { async *stream() { providerCalls++; assert.fail('No model'); }, async complete() { providerCalls++; assert.fail('No model'); },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ['text'] }),
    getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined };
  const local = createLocalGateway({ projectRoot: projectKey, pilotHome: home, builtinPlugins: [],
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: config }, __testModelFactory: () => model });
  const sessionKey = 'web:held', binding = { operationId: 'live-session', pluginName: 'held', pluginPath, managedRoot };
  const caller = { scope: {} }, observations = {};
  let pending;
  try {
    await local.ready;
    await local.gateway.prepareSession({ sessionKey, channelKey: 'web', projectKey });
    const runtime = local.registry.resolve(projectKey);
    assert(runtime.sessionLeases > 0);
    observations.leasesBeforeAbort = runtime.sessionLeases;
    await local.gateway.abortTurn({ sessionKey });
    assert.equal(runtime.sessionLeases, observations.leasesBeforeAbort);
    observations.abortRetainsSession = true;
    const databasePath = resolvePluginDeletionParticipantDatabase();
    await fs.mkdir(path.dirname(databasePath), { recursive: true });
    const database = new DatabaseSync(databasePath);
    database.exec('CREATE TABLE owner(id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
    database.prepare('INSERT INTO owner VALUES(1,?)').run(JSON.stringify({ token: 'original-web', state: 'active',
      identity: identities.getProcessIdentity(process.pid) }));
    database.close();
    recordPluginDeletionParticipantStage(databasePath, 'original-web', binding, 'prepared');
    pending = local.registry.beginPluginDeletion({ version: 1, ...binding }, caller);
    const early = await Promise.race([pending, new Promise(done => setTimeout(() => done(null), 300))]);
    observations.automaticPermit = early?.status === 'permitted';
    observations.leasesAfterAutomaticDrain = runtime.sessionLeases;
    assert.throws(() => local.registry.resolve(projectKey), /fenced/);
    if (!early) await local.gateway.closeSession({ sessionKey });
    const permit = await pending;
    assert.equal(permit.status, 'permitted');
    assert.equal(runtime.sessionLeases, 0);
    observations.publicCloseSettlesOriginalLease = true;
    recordPluginDeletionParticipantStage(databasePath, 'original-web', binding, 'stopped');
    recordPluginDeletionParticipantStage(databasePath, 'original-web', binding, 'cancelled');
    const finish = await local.registry.finishPluginDeletion({ version: 1, operationId: binding.operationId,
      permitId: permit.permitId, outcome: 'cancelled' }, caller);
    assert.equal(finish.status, 'released');
    await local.gateway.prepareSession({ sessionKey: 'web:after', channelKey: 'web', projectKey });
    observations.readmissionAfterRelease = true;
    assert.equal(providerCalls, 0);
    await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2) + '\n');
    assert.equal(observations.automaticPermit, true, 'deletion must invoke the original session close/drain owner before waiting for runtime disposal');
  } finally {
    await local.gateway.closeSession({ sessionKey });
    if (pending) await pending;
    await local.dispose();
  }
});

function controlledFixture() {
  const events = [];
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: {}, now: () => new Date(),
    pluginDeletionCoverage: { seal(_target, runtimes) { return { wholeRegistryDrain: true, runtimes,
      async drain() { events.push('coverage-drain'); }, async reconcile() { events.push('reconcile'); },
      async release() { events.push('coverage-release'); } }; } } });
  const runtime = { projectRoot: path.join(root, 'controlled'), runtimeState: 'active', sessionLeases: 0,
    pluginRuntime: { generation: 1 }, generationId: 'generation',
    memoryMaintenanceAbort: new AbortController(), publicModelAbort: new AbortController(),
    backgroundSubagents: { async shutdown() { events.push('subagents'); } },
    resourcesBundle: { async dispose() { events.push('runtime-dispose'); } } };
  registry.retainedRuntimes.add(runtime); registry.runtimes.set(runtime.projectRoot, runtime);
  const release = registry.acquireRuntimeLease(runtime);
  return { registry, runtime, release, events };
}

test('whole-registry drain joins original session release before disposing and resumes after reconciliation', async () => {
  const f = controlledFixture(); let allowClose;
  const closeGate = new Promise(done => { allowClose = done; });
  f.registry.setGateway({ async closeProjectSessions(input) {
    f.events.push(input.resume ? 'resume' : 'close');
    if (!input.resume) { await closeGate; await f.release(); }
    return { sessionKeys: [] };
  } });
  const owner = f.registry.sealPluginDeletion({ pluginName: 'held', pluginPath: '/controlled' });
  const pending = owner.drain();
  await new Promise(done => setImmediate(done));
  assert.deepEqual(f.events, ['close']);
  assert.throws(() => f.registry.resolve(f.runtime.projectRoot), /fenced/);
  allowClose(); await pending;
  assert.deepEqual(f.events, ['close', 'subagents', 'runtime-dispose', 'coverage-drain']);
  await owner.finish('cancelled');
  assert.deepEqual(f.events.slice(-3), ['reconcile', 'coverage-release', 'resume']);
  assert.equal(f.runtime.sessionLeases, 0);
});

test('original falsy session cleanup rejection retains deletion fence and never resumes admission', async () => {
  const f = controlledFixture();
  f.registry.setGateway({ async closeProjectSessions() { f.events.push('close'); throw false; } });
  const owner = f.registry.sealPluginDeletion({ pluginName: 'held', pluginPath: '/controlled-failure' });
  await assert.rejects(owner.drain(), error => error instanceof AggregateError && error.errors.length === 1 && error.errors[0] === false);
  assert.deepEqual(f.events, ['close']);
  assert.equal(f.runtime.sessionLeases, 1);
  assert.throws(() => f.registry.resolve(f.runtime.projectRoot), /fenced/);
  await f.release();
});

test('missing original session owner fails explicitly while retaining admission fence', async () => {
  const f = controlledFixture();
  const owner = f.registry.sealPluginDeletion({ pluginName: 'held', pluginPath: '/controlled-missing' });
  await assert.rejects(owner.drain(), /Original Gateway session drain is unavailable/);
  assert.equal(f.runtime.sessionLeases, 1);
  assert.throws(() => f.registry.resolve(f.runtime.projectRoot), /fenced/);
  await f.release();
});
