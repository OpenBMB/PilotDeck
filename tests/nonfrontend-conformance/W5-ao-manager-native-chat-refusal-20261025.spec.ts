import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function bounded(promise: Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Original timer did not reach native close')), 5000); })]); }
  finally { clearTimeout(timer); }
}

test('W5 public AO timer corrupt native catalog refuses before Gateway and stop drains close then explicit repair recovers', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-chat-refusal-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const now = new Date('2026-10-25T00:00:00Z'), sessionId = 'original-corrupt-chat';
  const history = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome: home, sessionId, now: () => now });
  await history.events.append(sessionId, 'original-turn', { type: 'accepted_input', messages: [{ role: 'user', content: [{ type: 'text', text: 'Original durable chat prompt' }] }] });
  await history.flush(); await history.dispose();
  const validBytes = await readFile(history.transcriptPath);
  await appendFile(history.transcriptPath, '{original-broken-json\n');
  const damaged = { bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs };
  const provider = createNativeAlwaysOnProjectStorageProvider(), storage = provider.create({ pilotHome: home, projectKey });
  const diagnostics: PilotConfigDiagnostic[] = [], config = parseAlwaysOnConfig({ trigger: { tickIntervalMinutes: 0.001, dailyBudget: 2, cooldownMinutes: 0 },
    projects: { [projectKey]: { enabled: true } } }, diagnostics);
  assert.ok(config); assert.deepEqual(diagnostics, []);
  const create = (runId: string) => createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => runId,
    alwaysOnStorageProvider: { create: () => storage }, logger: { info() {}, warn() {} } });
  const manager = create('native-refused-parent'), closeEntered = gate(), closeRelease = gate();
  const closes: string[] = []; let submits = 0;
  manager.bindAgentGateway({ async *submitTurn() { submits++; assert.fail('Damaged catalog must refuse before Gateway'); },
    async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); closeEntered.resolve(); await closeRelease.promise; } });
  try {
    await manager.start(); await bounded(closeEntered.promise);
    assert.equal(submits, 0); assert.equal(closes.length, 1);
    assert.equal(manager.getSessionOverrides().get(closes[0]), undefined); assert.equal(existsSync(storage.paths.discoveryLockFile), true);
    let stopped = false; const stopping = manager.stop(); void stopping.then(() => { stopped = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(stopped, false);
    const heldState = await storage.stateStore.read(now); assert.equal(heldState.todayRunCount, 1); assert.equal(heldState.lastRunId, 'native-refused-parent');
    assert.equal(heldState.lastFireOutcome, undefined); assert.equal(existsSync(storage.paths.runHistoryFile), false);
    closeRelease.resolve(); await stopping;
    assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal(stopped, true);
    assert.deepEqual({ bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs }, damaged);
    assert.equal(existsSync(storage.paths.runHistoryFile), false);
  } finally { closeRelease.resolve(); await manager.stop(); }
  await writeFile(history.transcriptPath, validBytes);
  const restored = { bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs };
  const recovered = create('native-recovered-parent'), recoveredEntered = gate(), recoveredRelease = gate();
  const recoveredCloses: string[] = [];
  recovered.bindAgentGateway({ async *submitTurn(input) {
    submits++; assert.equal(input.runId, 'native-recovered-parent.discovery'); assert.ok(input.message.includes('Original durable chat prompt'));
    recoveredEntered.resolve(); await recoveredRelease.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No recovery abort'); }, async closeSession(input) { recoveredCloses.push(input.sessionKey); } });
  try {
    await recovered.start(); await bounded(recoveredEntered.promise);
    const stopping = recovered.stop(); recoveredRelease.resolve(); await stopping;
    const state = await storage.stateStore.read(now); assert.equal(state.todayRunCount, 2); assert.equal(state.lastRunId, 'native-recovered-parent');
    assert.equal(state.lastFireOutcome, 'no_plan'); assert.ok(state.dormant?.since);
    const runs = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(runs.length, 1); assert.equal(runs[0].runId, 'native-recovered-parent'); assert.equal(runs[0].outcome, 'no_plan');
    assert.equal(submits, 1); assert.equal(recoveredCloses.length, 1); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.deepEqual({ bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs }, restored);
    t.diagnostic(JSON.stringify({ actualTimers: 2, firstGatewaySubmits: 0, totalGatewaySubmits: submits,
      stopWaitedOriginalNativeFailureClose: true, damagedBytesAndNsMtimePreserved: true, explicitFixtureRepair: true,
      recoveredBytesAndNsMtimePreserved: true, startedBudgetCount: state.todayRunCount, terminalHistory: runs.length,
      failedPreludeTerminalHistory: 0, modelCalls: 0 }));
  } finally { recoveredRelease.resolve(); await recovered.stop(); }
});
