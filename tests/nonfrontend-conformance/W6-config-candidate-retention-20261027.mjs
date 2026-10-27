import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const candidate = process.env.W6_CANDIDATE_ROOT, root = process.env.W6_ARTIFACT_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const {createLocalGateway} = await load('cli/createLocalGateway.js');
const {startPilotDeckServer} = await load('cli/PilotDeckServer.js');
const {readChannelRuntimeStatusSnapshot} = await load('adapters/channel/protocol/ChannelRuntimeStatus.js');
const {DEFAULT_MODEL_CAPABILITIES} = await load('model/protocol/capabilities.js');
const project = path.join(root, 'project'), home = path.join(root, 'pilot-home');
await fs.mkdir(project); await fs.mkdir(home, {recursive: true});
const configPath = path.join(project, 'pilotdeck.yaml');
const valid = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n';
const invalid = 'schemaVersion: 1\nagent: [\n';
const env = {...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_DISABLED: '1'};
let builds = 0, providerCalls = 0;
const model = {async *stream() {providerCalls++; assert.fail('No provider stream');},
  async complete() {providerCalls++; assert.fail('No provider complete');},
  getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({input: ['text']}),
  getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined};
const options = {projectRoot: project, pilotHome: home, env, builtinPlugins: [],
  __testModelFactory: () => {builds++; return model;}};
await fs.writeFile(configPath, invalid);
assert.throws(() => createLocalGateway(options), {code: 'CONFIG_YAML_INVALID'});
assert.equal(builds, 0);
assert.equal(await fs.readFile(configPath, 'utf8'), invalid);
await fs.writeFile(configPath, valid);
const local = createLocalGateway(options);
let server, releaseCleanup;
try {
  await local.ready;
  const original = local.registry.resolve(project), snapshot = local.configStore.getSnapshot();
  const baselineBuilds = builds, events = [], notifications = [];
  const unsubscribe = local.configStore.subscribe(event => notifications.push(event));
  const originalReload = local.registry.reload.bind(local.registry);
  let registryReloads = 0;
  local.registry.reload = async (...args) => {registryReloads++; return originalReload(...args);};
  await fs.writeFile(configPath, invalid);
  const refusal = await local.gateway.reloadConfig().then(() => assert.fail('Invalid config must refuse'), error => error);
  assert.equal(refusal.code, 'CONFIG_YAML_INVALID');
  unsubscribe();
  assert.equal(local.configStore.getSnapshot(), snapshot);
  assert.equal(local.registry.resolve(project), original);
  assert.equal(original.runtimeState, 'active');
  assert.equal(original.publicModelAbort.signal.aborted, false);
  assert.equal(builds, baselineBuilds); assert.equal(registryReloads, 0);
  assert.equal(notifications.length, 0);
  assert.equal(await fs.readFile(configPath, 'utf8'), invalid);
  const configEvidence = {initialLoadRefused: true, initialProviderBuilds: 0,
    reloadError: {name: refusal.name, code: refusal.code, message: refusal.message},
    snapshotVersion: snapshot.version, sameSnapshotObject: true, originalGeneration: original.generationId,
    samePublishedRuntime: true, oldState: original.runtimeState, registryReloads, configEvents: notifications.length,
    candidateBuildsAdded: builds - baselineBuilds, invalidBytesRetained: true};

  server = await startPilotDeckServer({gateway: local.gateway, pilotHome: home, port: 0, host: '127.0.0.1'});
  let starts = 0, liveOldHandles = 0, candidateStops = 0, candidateLive = false;
  const previous = {channelKey: 'telegram', async start() {
    const generation = ++starts; liveOldHandles++; events.push(`old:start:${generation}`);
    return {async stop(reason) {liveOldHandles--; events.push(`old:stop:${generation}:${reason}`);}};
  }};
  await server.hotStartChannel(previous);
  let entered;
  const enteredCleanup = new Promise(resolve => {entered = resolve;});
  const cleanup = new Promise(resolve => {releaseCleanup = resolve;});
  const failing = {channelKey: 'telegram', async start() {
    candidateLive = true; events.push('candidate:start');
    return {readiness: {state: 'failed', reason: 'controlled candidate not ready'}, async stop(reason) {
      candidateStops++; events.push(`candidate:stop:${reason}`); entered(); await cleanup;
      candidateLive = false; events.push('candidate:closed');
    }};
  }};
  let settled = false;
  const replacement = server.hotStartChannel(failing).then(() => ({ok: true}), error => ({ok: false, error}))
    .finally(() => {settled = true;});
  await enteredCleanup;
  assert.equal(settled, false); assert.equal(starts, 1); assert.equal(candidateLive, true);
  assert.equal(liveOldHandles, 0); assert.equal(candidateStops, 1);
  const held = {settled, starts, candidateLive, candidateStops, liveOldHandles};
  releaseCleanup();
  const failed = await replacement;
  assert.equal(failed.ok, false); assert.equal(failed.error.code, 'CHANNEL_NOT_READY');
  assert.equal(starts, 2); assert.equal(candidateLive, false); assert.equal(candidateStops, 1);
  assert.equal(liveOldHandles, 1);
  assert.deepEqual(events, ['old:start:1', 'old:stop:1:hot-reload', 'candidate:start',
    'candidate:stop:startup-failed', 'candidate:closed', 'old:start:2']);
  assert.equal(readChannelRuntimeStatusSnapshot(home).channels.telegram.state, 'connected');
  await server.close();
  assert.equal(liveOldHandles, 0); assert.equal(candidateStops, 1);
  assert.equal(readChannelRuntimeStatusSnapshot(home).channels.telegram.state, 'stopped');
  const channelEvidence = {held, events, candidateStops, oldStarts: starts, candidateLive,
    liveOldHandlesAfterClose: liveOldHandles, originalErrorCode: failed.error.code,
    restoredOriginalAdapter: true, restoredOriginalHandle: false,
    stopStatusFromOriginalProjection: 'stopped', realChannelSends: 0};
  await local.dispose();
  assert.throws(() => createLocalGateway(options), {code: 'CONFIG_YAML_INVALID'});
  assert.equal(await fs.readFile(configPath, 'utf8'), invalid);
  await fs.writeFile(configPath, valid);
  const cold = createLocalGateway(options);
  try {
    await cold.ready;
    assert.equal(cold.configStore.getSnapshot().config.agent.model.id, 'test/test');
    assert.equal(await fs.readFile(configPath, 'utf8'), valid);
  } finally {await cold.dispose();}
  assert.equal(providerCalls, 0);
  const observation = {candidate: process.env.W6_CANDIDATE_COMMIT, config: configEvidence, channel: channelEvidence,
    cold: {invalidLoadRefused: true, originalInvalidBytesRetained: true, explicitValidRestoreLoads: true,
      generationIsProcessLocalNotPersisted: true}, providerCalls, productionEdits: [],
    controlledInputs: ['Invalid YAML bytes', 'ChannelAdapter.start returns a real owned handle with controlled failed readiness',
      'Original candidate handle stop is held before original server can restore the old adapter'],
    full35_8Accepted: false};
  await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observation, null, 2) + '\n');
  console.log(JSON.stringify(observation));
} finally {
  releaseCleanup?.();
  await server?.close();
  await local.dispose();
}
