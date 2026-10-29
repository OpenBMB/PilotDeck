import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.js';
import {createModelRuntime} from '../../src/model/ModelRuntime.js';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.js';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.js';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';
import {AlwaysOnEventStore} from '../../src/always-on/storage/AlwaysOnEventStore.js';

test('W5 tracked Gateway phase wire preserves observed-only completeness for native Always-On events', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'ao-tracked-phase-'));
  const projectKey = path.join(root, 'project'), home = path.join(root, 'home');
  fs.mkdirSync(projectKey); fs.mkdirSync(path.join(home, 'projects', 'original'), {recursive: true});
  fs.writeFileSync(path.join(home, 'projects', 'original', '.cwd'), projectKey);
  const configPath = path.join(projectKey, 'pilotdeck.json');
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test', interactionProfile: 'headless'},
    router: {enabled: false, stats: {enabled: false}}, modules: {skills: {enabled: false}},
    extension: {builtinPluginsEnabled: {funasr: false}}, memory: {enabled: false}, telemetry: {enabled: false},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1/v1', apiKey: 'fixture', models: {test: {}}}}}}));
  const paths = resolveAlwaysOnPaths({pilotHome: home, projectKey});
  const native = new AlwaysOnEventStore(paths), runId = 'original-run';
  const events = ['apply_started', 'apply_completed'].map((phase, index) => ({schemaVersion: 1,
    eventId: `original-event-${index}`, runId, projectKey, phase, timestamp: `2026-10-28T00:00:0${index}.000Z`}));
  for (const event of events) await native.appendEvent(event);
  const files = [paths.eventsFile, paths.planIndexFile, paths.cycleIndexFile];
  const capture = () => files.map(file => fs.existsSync(file) ? {file, exists: true,
    bytes: fs.readFileSync(file).toString('base64'), mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)} : {file, exists: false});
  const before = capture();
  let local, server, client, failure, modelRequests = 0;
  const observed = {projectKey, home, events, before};
  try {
    local = createLocalGateway({projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
      builtinPlugins: [], env: {...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath,
        PILOTDECK_TELEMETRY_DISABLED: '1'},
      sessionTitleProviderFactory: () => ({providerId: 'none', async generate() { return null; }}),
      __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, {fetch: async () => {
        modelRequests++; assert.fail('Entity query must not request model');
      }})});
    await local.ready;
    server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'w5-phase-local-token'});
    client = new GatewayWsClient({url: server.wsUrl, token: server.token}); await client.connect();
    const base = {projectId: projectKey, sessionId: runId, sourceId: 'always-on.store', limit: 100};
    observed.phase = await client.request('entities_query_v2', {...base, entityType: 'always-on.phase'});
    observed.all = await client.request('entities_query_v2', base);
    observed.emptyPhase = await client.request('entities_query_v2', {...base, sessionId: 'absent-run', entityType: 'always-on.phase'});
    observed.plans = await client.request('entities_query_v2', {...base, entityType: 'always-on.plan'});
    observed.cycles = await client.request('entities_query_v2', {...base, entityType: 'always-on.cycle'});
    observed.direct = await local.gateway.entitiesQueryV2({...base, entityType: 'always-on.phase'});
    assert.deepEqual(observed.phase, JSON.parse(JSON.stringify(observed.direct)));
    assert.deepEqual(observed.phase.records.map(record => record.data.entityChange.action), ['apply_started', 'apply_completed']);
    for (const page of [observed.phase, observed.all, observed.emptyPhase]) {
      assert.equal(page.completeness, 'incomplete', JSON.stringify(observed));
      assert.ok(page.reasons.includes('always_on_phase_observed_records_only'));
    }
    assert.equal(observed.plans.completeness, 'complete'); assert.equal(observed.cycles.completeness, 'complete');
    assert.deepEqual(observed.plans.records, []); assert.deepEqual(observed.cycles.records, []);
    assert.deepEqual(capture(), before); assert.equal(modelRequests, 0);
  } catch (error) {failure = error.stack ?? String(error); throw error;}
  finally {
    client?.close(); await server?.close(); await local?.dispose();
    observed.after = capture();
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({...observed, modelRequests, failure: failure ?? null}, null, 2));
  }
});
