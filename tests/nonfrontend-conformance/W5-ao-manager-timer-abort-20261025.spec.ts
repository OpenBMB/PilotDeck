import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 public AO real timer discovery abort keeps original identity and stop joins settled tick plus held abort', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'timer-abort-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const now = new Date('2026-10-25T00:00:00Z');
  const provider = createNativeAlwaysOnProjectStorageProvider(), storage = provider.create({ pilotHome: home, projectKey });
  const diagnostics: PilotConfigDiagnostic[] = [];
  const config = parseAlwaysOnConfig({ trigger: { tickIntervalMinutes: 0.001, dailyBudget: 1, cooldownMinutes: 0 },
    projects: { [projectKey]: { enabled: true } } }, diagnostics);
  assert.ok(config); assert.deepEqual(diagnostics, []);
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'timer-abort-parent',
    alwaysOnStorageProvider: { create: () => storage }, sessionCatalog: { async list() { return []; } }, logger: { info() {}, warn() {} } });
  const entered = gate(), finish = gate(), abortEntered = gate(), abortRelease = gate(), closed = gate();
  const requests: Array<{ sessionKey: string; runId: string }> = [], aborts: unknown[] = [], closes: string[] = [];
  manager.bindAgentGateway({ async *submitTurn(input) {
    requests.push({ sessionKey: input.sessionKey, runId: input.runId });
    assert.equal(input.runId, 'timer-abort-parent.discovery'); entered.resolve(); await finish.promise;
    yield { type: 'error', code: 'aborted', message: 'Original controlled discovery abort', recoverable: false };
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
  }, async abortTurn(input) { aborts.push(input); abortEntered.resolve(); await abortRelease.promise; },
  async closeSession(input) { closes.push(input.sessionKey); closed.resolve(); } });
  let timer: ReturnType<typeof setTimeout> | undefined, aborting: ReturnType<typeof manager.abortRun> | undefined, stopping: Promise<void> | undefined;
  try {
    await manager.start();
    await Promise.race([entered.promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Real timer discovery not entered')), 5000); })]);
    clearTimeout(timer); const request = requests[0]; assert.equal(requests.length, 1);
    assert.equal(existsSync(storage.paths.discoveryLockFile), true); assert.ok(manager.getSessionOverrides().get(request.sessionKey));
    assert.equal((await manager.abortRun({ projectKey, sessionKey: 'foreign' })).error?.code, 'session_not_active'); assert.equal(aborts.length, 0);
    const command = { projectKey, sessionKey: request.sessionKey, reason: 'original timer discovery abort' };
    aborting = manager.abortRun(command); command.projectKey = '/late-project'; command.sessionKey = 'late-session'; command.reason = 'late-reason';
    await abortEntered.promise; let aborted = false; void aborting.then(() => { aborted = true; });
    let stopped = false; stopping = manager.stop(); assert.equal(manager.stop(), stopping); void stopping.then(() => { stopped = true; });
    assert.equal((await manager.abortRun({ projectKey, sessionKey: request.sessionKey })).error?.code, 'not_ready');
    await assert.rejects(manager.start(), /draining/);
    finish.resolve(); await closed.promise;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(stopped, false); assert.equal(aborted, false);
    assert.equal(manager.getSessionOverrides().get(request.sessionKey), undefined);
    assert.deepEqual(aborts, [{ sessionKey: request.sessionKey, runId: request.runId, reason: 'original timer discovery abort' }]);
    abortRelease.resolve(); const result = await aborting; await stopping;
    assert.deepEqual(result, { aborted: true, sessionKey: request.sessionKey, runId: 'timer-abort-parent' });
    assert.equal(stopped, true); assert.equal(requests.length, 1); assert.deepEqual(closes, [request.sessionKey]);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    const cold = provider.create({ pilotHome: home, projectKey }), state = await cold.stateStore.read(now);
    assert.equal(state.lastRunId, 'timer-abort-parent'); assert.equal(state.lastFireOutcome, 'failed'); assert.equal(state.todayRunCount, 1);
    assert.equal(state.activeWorkCycleId, undefined); assert.deepEqual((await cold.planStore.readIndex()).plans, []);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'timer-abort-parent'); assert.equal(history[0].outcome, 'failed');
    assert.equal(history[0].error.code, 'aborted');
    t.diagnostic(JSON.stringify({ actualTimer: true, manualTickCalls: 0, requests, aborts, closes, result,
      stopJoinedOriginalAbort: true, history: history.length, coldOutcome: state.lastFireOutcome, modelCalls: 0 }));
  } finally { clearTimeout(timer); finish.resolve(); abortRelease.resolve(); await aborting; await stopping; await manager.stop(); }
});
