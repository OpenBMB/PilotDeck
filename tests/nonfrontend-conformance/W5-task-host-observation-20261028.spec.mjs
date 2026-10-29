import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.js';
import {createModelRuntime} from '../../src/model/ModelRuntime.js';

async function until(check, label) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) { const result = await check(); if (result) return result; await delay(20); }
  throw new Error(`Timed out: ${label}`);
}

test('W5 actual Gateway task_create retains stored turn observation through late native child settlement and cold host restore', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-host-'));
  const projectRoot = path.join(root, 'project'), home = path.join(root, 'home'), storageRoot = path.join(root, 'trace');
  fs.mkdirSync(projectRoot); fs.mkdirSync(path.join(home, 'projects', 'original'), {recursive: true});
  fs.writeFileSync(path.join(home, 'projects', 'original', '.cwd'), projectRoot);
  const configPath = path.join(projectRoot, 'pilotdeck.json');
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1,
    agent: {model: 'test/test', interactionProfile: 'headless', maxContextTokens: 8192, maxOutputTokens: 1024},
    router: {enabled: false, stats: {enabled: false}}, modules: {skills: {enabled: false}},
    extension: {builtinPluginsEnabled: {funasr: false}}, memory: {enabled: false}, telemetry: {enabled: false},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1/v1', apiKey: 'fixture',
      models: {test: {capabilities: {supportsStreaming: false, supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024}}}}}}}));
  const releasePath = path.join(root, 'release');
  const childCode = `const fs=require('node:fs');process.stdout.write('original-ready');const timer=setInterval(()=>{if(fs.existsSync(${JSON.stringify(releasePath)})){clearInterval(timer);process.stdout.write('-completed');}},10);`;
  const command = `${JSON.stringify(process.execPath)} -e '${childCode.replaceAll("'", "'\\''")}'`;
  const sessionId = 'original-task-session', runId = 'original-task-run';
  const requests = [], events = [];
  let modelCalls = 0, local, cold, failure;
  const options = {projectRoot, fallbackProjectRoot: projectRoot, pilotHome: home, builtinPlugins: [],
    permissionMode: 'bypassPermissions', interactionProfile: 'headless',
    env: {...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath,
      PILOTDECK_STORAGE_ROOT: storageRoot, PILOTDECK_TELEMETRY_DISABLED: '1'},
    sessionTitleProviderFactory: () => ({providerId: 'none', async generate() { return null; }}),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, {fetch: async (_url, init) => {
      const request = JSON.parse(String(init.body)); requests.push(request); modelCalls++;
      assert.ok(modelCalls <= 2, 'Only original task tool turn and final answer');
      const message = modelCalls === 1
        ? {role: 'assistant', content: null, tool_calls: [{id: 'original-task-call', type: 'function',
          function: {name: 'task_create', arguments: JSON.stringify({command, agentId: 'original-agent'})}}]}
        : {role: 'assistant', content: 'Background task accepted.'};
      return new Response(JSON.stringify({choices: [{message, finish_reason: modelCalls === 1 ? 'tool_calls' : 'stop'}],
        usage: {prompt_tokens: 10, completion_tokens: 5, total_tokens: 15}}), {headers: {'content-type': 'application/json'}});
    }})};
  const observed = {scope: {projectRoot, home, storageRoot}, boundary: 'Actual local Gateway, default stdio AgentLoop, native tool/provider and physical child; controlled local model fetch. Same-process replacement Gateway cold restore; no WS/SDK or crash claim.'};
  try {
    local = createLocalGateway(options); await local.ready;
    for await (const event of local.gateway.submitTurn({projectKey: projectRoot, sessionKey: sessionId,
      channelKey: 'test', runId, message: 'Create the background task once and return without waiting.',
      mode: 'bypassPermissions', canPrompt: false, allowedTools: ['task_create'], timeoutMs: 20000})) events.push(event);
    fs.writeFileSync(path.join(root, 'turn-events.json'), JSON.stringify(events, null, 2));
    assert.equal(events.filter(event => event.type === 'turn_completed').length, 1, JSON.stringify(events));
    assert.equal(events.some(event => event.type === 'error'), false, JSON.stringify(events));
    assert.equal(modelCalls, 2);
    const tasks = local.registry.resolve(projectRoot).executionWorld.backgroundTasks;
    const task = tasks.list().find(value => value.agentId === 'original-agent'); assert.ok(task, JSON.stringify(events));
    observed.taskId = task.taskId; observed.pid = task.pid;
    assert.equal(task.sessionId, sessionId); assert.equal(task.status, 'running');
    assert.ok(Number.isSafeInteger(task.pid)); process.kill(task.pid, 0);
    await until(() => tasks.getOutput(task.taskId, 0, 100).content === 'original-ready', 'physical child ready');
    const filter = {projectId: projectRoot, sessionId, entityType: 'task', entityId: task.taskId, limit: 100};
    const query = (gateway, sourceId) => gateway.entitiesQueryV2({...filter, sourceId});
    const liveBefore = await query(local.gateway, 'runtime-live');
    assert.deepEqual(liveBefore.records.map(record => record.data.entityChange.action), ['admitted', 'running']);
    const taskOperationId = liveBefore.records[0].correlation.operationId;
    assert.ok(taskOperationId); assert.notEqual(taskOperationId, runId);
    assert.ok(liveBefore.records.every(record => record.correlation.operationId === taskOperationId
      && record.correlation.parentOperationId === runId && record.correlation.logicalCallId === 'original-task-call'));
    const traceBefore = await until(async () => {
      const page = await query(local.gateway, 'runtime-trace'); return page.records.length === 2 ? page : null;
    }, 'original stored task records');
    assert.equal(traceBefore.completeness, 'incomplete');
    fs.writeFileSync(releasePath, 'release');
    await tasks.wait(task.taskId); assert.equal(tasks.get(task.taskId).status, 'completed');
    const traceAfter = await until(async () => {
      const page = await query(local.gateway, 'runtime-trace'); return page.records.length === 3 ? page : null;
    }, 'late stored task completion');
    assert.deepEqual(traceAfter.records.map(record => record.data.entityChange.action), ['admitted', 'running', 'completed']);
    assert.ok(traceAfter.reasons.includes('runtime_entity_producer_coverage_unavailable'));
    assert.ok(traceAfter.records.every(record => record.correlation.operationId === taskOperationId
      && record.correlation.parentOperationId === runId && record.correlation.logicalCallId === 'original-task-call'));
    const liveAfter = await query(local.gateway, 'runtime-live');
    assert.deepEqual(traceAfter.records.map(record => record.eventId), liveAfter.records.map(record => record.eventId));
    assert.equal(tasks.getOutput(task.taskId, 0, 100).content, 'original-ready-completed');
    await until(() => {try {process.kill(task.pid, 0); return false;} catch (error) {assert.equal(error.code, 'ESRCH'); return true;}}, 'original physical child exit');
    await local.dispose(); local = undefined;
    const stateFile = path.join(projectRoot, '.pilotdeck', 'background-tasks', 'state.json');
    const outputFile = path.join(projectRoot, '.pilotdeck', 'background-tasks', 'output', `${task.taskId}.log`);
    const snapshots = [stateFile, outputFile].map(file => ({file, bytes: fs.readFileSync(file),
      mtime: fs.statSync(file, {bigint: true}).mtimeNs}));
    cold = createLocalGateway(options); await cold.ready;
    const restoredTasks = cold.registry.resolve(projectRoot).executionWorld.backgroundTasks;
    assert.equal(restoredTasks.get(task.taskId).status, 'completed');
    const restored = await query(cold.gateway, 'runtime-live');
    assert.deepEqual(restored.records.map(record => record.data.entityChange.action), ['restored']);
    assert.equal(restored.completeness, 'process_local');
    assert.ok(!liveAfter.records.some(record => record.eventId === restored.records[0].eventId));
    const retained = await query(cold.gateway, 'runtime-trace');
    assert.deepEqual(retained.records, traceAfter.records); assert.equal(retained.completeness, 'incomplete');
    assert.equal(modelCalls, 2);
    await cold.dispose(); cold = undefined;
    for (const snapshot of snapshots) {
      assert.deepEqual(fs.readFileSync(snapshot.file), snapshot.bytes);
      assert.equal(fs.statSync(snapshot.file, {bigint: true}).mtimeNs, snapshot.mtime);
    }
    Object.assign(observed, {modelCalls, taskOperationId, liveBefore, traceBefore, liveAfter, traceAfter, restored, retained,
      snapshots: snapshots.map(({file, mtime}) => ({file, mtime: String(mtime)})),
      physicalChildExited: true, nativeStateBytesAndMtimePreserved: true, coldModelCalls: 0});
  } catch (error) {failure = error.stack ?? String(error); throw error;}
  finally {
    fs.writeFileSync(releasePath, 'release');
    await local?.dispose(); await cold?.dispose();
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({...observed, requests, modelCalls, failure: failure ?? null}, null, 2));
  }
});
