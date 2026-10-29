import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import test from 'node:test';
import {createStandaloneAlwaysOnControl} from '../../src/always-on/runtime/createApplyHandler.ts';
import {createNativeAlwaysOnProjectStorageProvider} from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.ts';
import {SessionConfigOverrides} from '../../src/always-on/runtime/SessionConfigOverrides.ts';

async function cold(scene, input, label) {
  const inputPath = path.join(scene, `${label}-input.json`), output = path.join(scene, `${label}-output.json`);
  fs.writeFileSync(inputPath, JSON.stringify(input, null, 2));
  const args = ['--import', 'tsx', 'tests/nonfrontend-conformance/W5-ao-cold-index-wire-worker-20261028.mjs'];
  const child = spawn(process.execPath, args, {cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, NODE_OPTIONS: '', W5_AO_WIRE_INPUT: inputPath, W5_AO_WIRE_OUTPUT: output}});
  let stdout = '', stderr = '', timedOut = false;
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, 40000);
  const exit = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({code, signal}));
  }).finally(() => clearTimeout(timer));
  const receipt = {pid: child.pid, argv: [process.execPath, ...args], inputPath, output, ...exit, timedOut, stdout, stderr};
  fs.writeFileSync(path.join(scene, `${label}-receipt.json`), JSON.stringify(receipt, null, 2));
  assert.deepEqual([exit.code, exit.signal, timedOut], [0, null, false], stdout + stderr);
  return {receipt, result: JSON.parse(fs.readFileSync(output, 'utf8'))};
}

for (const damagedIndex of ['planIndexFile', 'cycleIndexFile']) {
  test(`W5 cold LocalGateway SDK wire refuses damaged ${damagedIndex} and restored source stays observed-only`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const scene = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'ao-index-wire-'));
    const home = path.join(scene, 'pilot-home'), projectKey = path.join(scene, 'project');
    fs.mkdirSync(projectKey);
    fs.mkdirSync(path.join(home, 'projects', 'original'), {recursive: true});
    fs.writeFileSync(path.join(home, 'projects', 'original', '.cwd'), projectKey);
    const configPath = path.join(home, 'pilotdeck.yaml');
    fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'test/test', interactionProfile: 'headless'},
      modules: {skills: {enabled: false}}, extension: {builtinPluginsEnabled: {funasr: false}},
      model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: {test: {}}}}}}));
    const storage = createNativeAlwaysOnProjectStorageProvider().create({pilotHome: home, projectKey});
    const cwd = path.join(storage.paths.snapshotsDir, 'original');
    fs.mkdirSync(cwd, {recursive: true});
    const now = new Date('2026-10-28T00:00:00Z');
    await storage.cycleStore.create({runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd, metadata: {}}, 'seed', 'cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original');
    await storage.planStore.upsert({id: 'plan', title: 'Original', status: 'completed', createdAt: now.toISOString(),
      summary: '', rationale: '', dedupeKey: 'original', sourceRunId: 'seed', planFilePath, workCycleId: 'cycle'});
    await storage.cycleStore.addPlan('cycle', 'plan');
    const submits = [], closes = [];
    const control = createStandaloneAlwaysOnControl({pilotHome: home, sessionOverrides: new SessionConfigOverrides(),
      alwaysOnStorageProvider: {create: () => storage}, agentGateway: {
        async *submitTurn(input) { submits.push({runId: input.runId, sessionKey: input.sessionKey});
          yield {type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed'}; },
        async closeSession(input) { closes.push(input.sessionKey); }, async abortTurn() { assert.fail('No abort'); }}});
    try {
      const applied = await control.applyCycle({projectKey, projectName: 'Original', workCycleId: 'cycle'});
      assert.equal(applied.error, undefined);
      await control.stop();
      assert.equal(submits.length, 1);
      assert.deepEqual(closes, [submits[0].sessionKey]);
      const events = fs.readFileSync(storage.paths.eventsFile, 'utf8').trim().split('\n').map(JSON.parse);
      assert.equal(events.length, 2);
      const runId = events[0].runId, scope = {projectId: projectKey, sessionId: submits[0].sessionKey};
      const original = fs.readFileSync(storage.paths[damagedIndex]);
      fs.writeFileSync(path.join(scene, 'original-index.bytes'), original);
      fs.writeFileSync(storage.paths[damagedIndex], '{damaged-index');
      const input = {home, projectKey, configPath, paths: storage.paths, scope, runId, events};
      const damaged = await cold(scene, {...input, mode: 'damaged'}, 'damaged');
      fs.writeFileSync(storage.paths[damagedIndex], original);
      const restored = await cold(scene, {...input, mode: 'restored'}, 'restored');
      assert.notEqual(damaged.receipt.pid, restored.receipt.pid);
      assert.equal(submits.length, 1);
      assert.equal(closes.length, 1);
      fs.writeFileSync(path.join(scene, 'observations.json'), JSON.stringify({pid: process.pid, damagedIndex,
        input, submits, closes, damaged, restored, producerRedispatch: false,
        boundary: 'Actual cold LocalGateway/server/SDK WebSocket processes after actual standalone apply with controlled turn. Test-owned index damage and exact-byte restoration; no real model/apply business effect, automatic repair or crash semantics.'}, null, 2));
    } finally { await control.stop(); }
  });
}
