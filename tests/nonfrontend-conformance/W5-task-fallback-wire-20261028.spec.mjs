import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.js';
import {createModelRuntime} from '../../src/model/ModelRuntime.js';
import {RuntimeObservation} from '../../src/agent/runtime/observation/RuntimeObservation.js';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.js';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.js';

async function until(check) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) { if (await check()) return; await delay(20); }
  throw new Error('Original physical child did not exit');
}

test('W5 actual Gateway outside-turn task fallback survives real authenticated entity wire pagination and scope refusal', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-fallback-wire-'));
  const projectRoot = path.join(root, 'project'), home = path.join(root, 'home'), traceRoot = path.join(root, 'trace');
  fs.mkdirSync(projectRoot); fs.mkdirSync(path.join(home, 'projects', 'original'), {recursive: true});
  fs.writeFileSync(path.join(home, 'projects', 'original', '.cwd'), projectRoot);
  const configPath = path.join(projectRoot, 'pilotdeck.json');
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test', interactionProfile: 'headless'},
    router: {enabled: false, stats: {enabled: false}}, modules: {skills: {enabled: false}},
    extension: {builtinPluginsEnabled: {funasr: false}}, memory: {enabled: false}, telemetry: {enabled: false},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1/v1', apiKey: 'fixture', models: {test: {}}}}}}));
  const options = {projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home, builtinPlugins: [],
    permissionMode: 'bypassPermissions', interactionProfile: 'headless',
    env: {...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath,
      PILOTDECK_STORAGE_ROOT: traceRoot, PILOTDECK_TELEMETRY_DISABLED: '1'},
    sessionTitleProviderFactory: () => ({providerId: 'none', async generate() { return null; }}),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, {fetch: async () => {
      assert.fail('Outside-turn native task must not request a model');
    }})};
  let local, server, client, failure;
  const observed = {scope: {projectRoot, home, traceRoot}, foreignRecords: []};
  try {
    local = createLocalGateway(options); await local.ready;
    const tasks = local.registry.resolve(projectRoot).executionWorld.backgroundTasks;
    assert.equal(RuntimeObservation.current(), undefined);
    const foreign = new RuntimeObservation({projectId: path.join(root, 'foreign'), sessionId: 'foreign-session',
      operationId: 'foreign-operation', logicalCallId: 'foreign-call'}, {emit(record) { observed.foreignRecords.push(record); }});
    const code = "process.stdout.write('fallback-output')";
    const command = `${JSON.stringify(process.execPath)} -e ${JSON.stringify(code)}`;
    const task = await foreign.run(() => tasks.start({command, cwd: projectRoot,
      sessionId: 'fallback-session', agentId: 'fallback-agent'}));
    observed.taskId = task.taskId; observed.pid = task.pid;
    assert.equal((await tasks.wait(task.taskId)).outcome, 'completed');
    await until(() => {try {process.kill(task.pid, 0); return false;} catch (error) {assert.equal(error.code, 'ESRCH'); return true;}});
    assert.equal(tasks.getOutput(task.taskId, 0, 100).content, 'fallback-output');
    assert.deepEqual(observed.foreignRecords, []);
    server = await startGatewayServer({gateway: local.gateway, port: 0, token: 'w5-fallback-local-token'});
    observed.wsUrl = server.wsUrl;
    const bad = new GatewayWsClient({url: server.wsUrl, token: 'wrong-fixture-token'});
    try { await assert.rejects(bad.connect()); } finally {bad.close();}
    client = new GatewayWsClient({url: server.wsUrl, token: server.token});
    const hello = await client.connect(); observed.hello = hello;
    const filter = {projectId: projectRoot, sessionId: 'fallback-session', entityType: 'task', entityId: task.taskId, limit: 1};
    const wire = query => client.request('entities_query_v2', query);
    const ambiguous = await wire(filter);
    assert.equal(ambiguous.completeness, 'unavailable'); assert.ok(ambiguous.reasons.includes('entity_source_required'));
    const first = await wire({...filter, sourceId: 'runtime-live'}); assert.ok(first.nextCursor);
    const nextInput = {...filter, sourceId: 'runtime-live', cursor: first.nextCursor};
    const second = await wire(nextInput), repeated = await wire(nextInput);
    assert.deepEqual(second.records, repeated.records);
    assert.deepEqual(second.reasons, repeated.reasons); assert.ok(second.nextCursor); assert.ok(repeated.nextCursor);
    const third = await wire({...filter, sourceId: 'runtime-live', cursor: second.nextCursor});
    assert.equal(third.nextCursor, undefined);
    const pages = [first, second, third], records = pages.flatMap(page => page.records);
    assert.deepEqual(records.map(record => record.data.entityChange.action), ['admitted', 'running', 'completed']);
    assert.ok(records.every(record => record.correlation.sessionId === 'fallback-session'
      && record.correlation.operationId !== 'foreign-operation' && record.correlation.logicalCallId !== 'foreign-call'));
    assert.ok(pages.every(page => page.durability === 'memory' && page.completeness === 'process_local'));
    const direct = await local.gateway.entitiesQueryV2({...filter, sourceId: 'runtime-live', limit: 100});
    assert.deepEqual(records, JSON.parse(JSON.stringify(direct.records)));
    await assert.rejects(wire({...nextInput, projectId: path.join(root, 'foreign')}), error => error.code === 'ENTITY_SCOPE_DENIED');
    await assert.rejects(wire({...nextInput, sessionId: 'foreign-session'}), error => error.code === 'ENTITY_CURSOR_UNAVAILABLE');
    await assert.rejects(wire({...nextInput, sourceId: 'runtime-trace'}), error => error.code === 'ENTITY_CURSOR_UNAVAILABLE');
    const missingSource = await wire({...filter, sourceId: 'task-native'});
    assert.equal(missingSource.completeness, 'unavailable'); assert.deepEqual(missingSource.records, []);
    const trace = await wire({...filter, sourceId: 'runtime-trace', limit: 100});
    assert.equal(trace.completeness, 'unavailable'); assert.equal(trace.durability, 'durable');
    assert.deepEqual(trace.records, []); assert.ok(trace.reasons.includes('runtime_entity_history_unavailable'));
    Object.assign(observed, {pages, repeated, direct, ambiguous, missingSource, trace,
      denied: ['invalid-token', 'foreign-project', 'cursor-session-change', 'cursor-source-change'],
      physicalChildExited: true, output: tasks.getOutput(task.taskId, 0, 100),
      boundary: 'Actual local Gateway native execution world, foreign current observation fallback and authenticated loopback generic entities_query_v2. No stored turn/model/RemoteGateway named wrapper/SDK/actor authorization/cold restart claim.'});
  } catch (error) {failure = error.stack ?? String(error); throw error;}
  finally {
    client?.close(); await server?.close(); await local?.dispose();
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({...observed, failure: failure ?? null}, null, 2));
  }
});
