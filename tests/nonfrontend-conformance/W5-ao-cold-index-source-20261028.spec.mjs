import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import test from 'node:test';
import {createStandaloneAlwaysOnControl} from '../../src/always-on/runtime/createApplyHandler.ts';
import {createNativeAlwaysOnProjectStorageProvider} from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.ts';
import {SessionConfigOverrides} from '../../src/always-on/runtime/SessionConfigOverrides.ts';
import {DiscoveryFire} from '../../src/always-on/runtime/DiscoveryFire.ts';

async function cold(scene, input, label) {
  const inputPath = path.join(scene, `${label}-input.json`);
  const output = path.join(scene, `${label}-observations.json`);
  fs.writeFileSync(inputPath, JSON.stringify(input, null, 2));
  const args = ['--import', 'tsx', 'tests/nonfrontend-conformance/W5-ao-cold-index-source-worker-20261028.mjs'];
  const child = spawn(process.execPath, args, {cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, NODE_OPTIONS: '', W5_AO_COLD_INPUT: inputPath, W5_AO_COLD_OUTPUT: output}});
  let stdout = '', stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  const exit = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (exitCode, signal) => resolve({exitCode, signal}));
  }).finally(() => clearTimeout(timer));
  const receipt = {pid: child.pid, argv: [process.execPath, ...args], input: inputPath, output, ...exit, stdout, stderr};
  fs.writeFileSync(path.join(scene, `${label}-receipt.json`), JSON.stringify(receipt, null, 2));
  assert.deepEqual(exit, {exitCode: 0, signal: null}, stdout + stderr);
  const observation = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.equal(observation.pid, child.pid);
  assert.equal(observation.originalBytesAndMtimePreserved, true);
  return {receipt, observation};
}

for (const damagedIndex of ['planIndexFile', 'cycleIndexFile']) {
  test(`W5 original AO apply cold phase read refuses damaged ${damagedIndex} without repair and restores exact identity`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const scene = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `ao-cold-${damagedIndex}-`));
    const projectKey = path.join(scene, 'project');
    fs.mkdirSync(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({pilotHome: scene, projectKey});
    const workspace = path.join(storage.paths.snapshotsDir, 'original');
    fs.mkdirSync(workspace, {recursive: true});
    const now = new Date('2026-10-28T00:00:00Z');
    await storage.cycleStore.create({runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {}}, 'seed', 'cycle', now);
    const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original');
    await storage.planStore.upsert({id: 'plan', title: 'Original', status: 'completed', createdAt: now.toISOString(),
      summary: '', rationale: '', dedupeKey: 'original', sourceRunId: 'seed', planFilePath, workCycleId: 'cycle'});
    await storage.cycleStore.addPlan('cycle', 'plan');
    const overrides = new SessionConfigOverrides();
    const submits = [], closes = [], liveRecords = [];
    const control = createStandaloneAlwaysOnControl({pilotHome: scene, sessionOverrides: overrides,
      alwaysOnStorageProvider: {create: () => storage}, entityObservationSink: {emit: record => liveRecords.push(record)},
      agentGateway: {async *submitTurn(input) {
        submits.push({runId: input.runId, sessionKey: input.sessionKey});
        yield {type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed'};
      }, async closeSession(input) { closes.push(input.sessionKey); }, async abortTurn() { assert.fail('No abort'); }}});
    try {
      const applied = await control.applyCycle({projectKey, projectName: 'Original', workCycleId: 'cycle'});
      assert.equal(applied.error, undefined);
      await control.stop();
      assert.equal(submits.length, 1);
      assert.deepEqual(closes, [submits[0].sessionKey]);
      assert.equal(overrides.get(submits[0].sessionKey), undefined);
      const events = fs.readFileSync(storage.paths.eventsFile, 'utf8').trim().split('\n').map(JSON.parse);
      assert.equal(events.length, 2);
      const runId = events[0].runId;
      assert.ok(events.every(event => event.runId === runId));
      assert.equal(submits[0].runId, `${runId}.apply`);
      assert.equal(submits[0].sessionKey, DiscoveryFire.deriveApplySessionKey(projectKey, runId));
      const scope = {projectId: projectKey, sessionId: submits[0].sessionKey};
      const files = [storage.paths.eventsFile, storage.paths.planIndexFile, storage.paths.cycleIndexFile, storage.paths.stateFile];
      const snapshot = () => files.filter(file => fs.existsSync(file)).map(file => ({file,
        bytes: fs.readFileSync(file).toString('base64'), mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs)}));
      const original = fs.readFileSync(storage.paths[damagedIndex]);
      const heldPath = path.join(scene, 'original-index.bytes');
      fs.writeFileSync(heldPath, original);
      fs.writeFileSync(storage.paths[damagedIndex], '{broken-index');
      const damagedSnapshot = snapshot();
      const failed = await cold(scene, {mode: 'damaged', paths: storage.paths, scope, runId, events}, 'damaged');
      assert.deepEqual(snapshot(), damagedSnapshot);
      fs.writeFileSync(storage.paths[damagedIndex], original);
      const restoredSnapshot = snapshot();
      const restored = await cold(scene, {mode: 'restored', paths: storage.paths, scope, runId, events}, 'restored');
      assert.notEqual(failed.receipt.pid, restored.receipt.pid);
      assert.notEqual(restored.receipt.pid, process.pid);
      assert.deepEqual(snapshot(), restoredSnapshot);
      assert.equal(submits.length, 1);
      assert.equal(closes.length, 1);
      fs.writeFileSync(path.join(scene, 'observations.json'), JSON.stringify({pid: process.pid, damagedIndex,
        runId, scope, submits, closes, events, liveRecords, originalIndex: heldPath,
        damagedSnapshot, restoredSnapshot, coldPids: [failed.receipt.pid, restored.receipt.pid],
        noProducerRedispatch: true, childReceipts: [failed.receipt, restored.receipt],
        boundary: 'Actual standalone manager/runtime/DiscoveryFire/native stores with controlled successful turn facade. Two independent source-only child processes; test-owned damage and explicit exact-byte restoration. Not public adapter, real model/apply business effect, full Gateway, crash or automatic recovery.'}, null, 2));
    } finally { await control.stop(); }
  });
}
