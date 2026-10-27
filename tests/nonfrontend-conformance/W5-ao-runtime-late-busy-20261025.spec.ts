import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import type { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 started AO Runtime original Fire submits discovery after busy changes during locked capacity lookup', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-runtime-late-busy-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const now = new Date('2026-10-25T00:00:00Z');
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  await new DiscoveryStateStore(storage.paths).write({ ...defaultDiscoveryState(now), activeWorkCycleId: 'original-cycle' });
  await storage.cycleStore.create({ projectKey, runId: 'seed', strategy: 'snapshot-copy', cwd: projectKey, metadata: {} }, 'seed', 'original-cycle', now);
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0, tickIntervalMinutes: 60 },
    projects: { [projectKey]: { enabled: true } } }, [])!;
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
  const entered = deferred(), release = deferred(), getRecord = storage.cycleStore.getRecord.bind(storage.cycleStore);
  let cycleReads = 0, busy = false, busyCalls = 0, submits = 0, ids = 0;
  storage.cycleStore.getRecord = async id => {
    assert.equal(id, 'original-cycle');
    if (++cycleReads === 2) { assert.ok(existsSync(storage.paths.discoveryLockFile)); entered.resolve(); await release.promise; }
    return getRecord(id);
  };
  const runtime = createAlwaysOnRuntime({ pilotHome: home, projectKey, config, now: () => now,
    uuid: () => 'runtime-' + ++ids, runContexts: contexts, sessionOverrides: overrides,
    alwaysOnStorageProvider: { create(input) { assert.deepEqual(input, { pilotHome: home, projectKey }); return storage; } },
    isSessionInFlight() { busyCalls++; return busy; }, logger: { info() {}, warn() {} },
    sessionCatalog: { async list() { return []; } }, sessionTranscriptReader: {
      async read() { assert.fail('Empty catalog has no transcript'); }, async readUserPromptDigest() { assert.fail('Empty catalog has no digest'); } } });
  const sessionKey = DiscoveryFire.deriveDiscoverySessionKey(projectKey, 'runtime-1'), closes: string[] = [];
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits++; assert.equal(busy, true); assert.equal(busyCalls, 2); assert.equal(cycleReads, 3);
    assert.ok(existsSync(storage.paths.discoveryLockFile));
    assert.equal(input.runId, 'runtime-1.discovery'); assert.equal(input.sessionKey, sessionKey);
    assert.equal(input.projectKey, projectKey); assert.equal(input.mode, 'bypassPermissions'); assert.ok(input.message.length > 0);
    assert.equal(contexts.getDiscovery(sessionKey)?.runId, 'runtime-1');
    assert.equal(overrides.get(sessionKey)?.canPrompt, false);
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  await runtime.start();
  const scheduler = (runtime as unknown as { scheduler: DiscoveryScheduler }).scheduler; assert.ok(scheduler);
  const tick = scheduler.runTickOnce(), observed = Promise.allSettled([tick]);
  try {
    await entered.promise; assert.equal(busyCalls, 2); assert.equal(submits, 0);
    busy = true; release.resolve();
    assert.deepEqual(await tick, { outcome: 'fired' }); assert.equal(submits, 1); assert.equal(busyCalls, 2);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'dormant_no_signal' });
    await runtime.stop();
    const cold = await new DiscoveryStateStore(storage.paths).read(now);
    assert.equal(cold.todayRunCount, 1); assert.equal(cold.lastRunId, 'runtime-1'); assert.equal(cold.lastFireOutcome, 'no_plan');
    assert.equal(cold.activeWorkCycleId, 'original-cycle'); assert.equal(cold.dormant?.since, now.toISOString());
    assert.deepEqual(closes, [sessionKey]); assert.deepEqual(contexts.list(), []); assert.equal(overrides.get(sessionKey), undefined);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trimEnd().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].runId, 'runtime-1'); assert.equal(history[0].outcome, 'no_plan');
    t.diagnostic(JSON.stringify({ publicRuntimeStarted: true, heldStage: 'second cycle getRecord after locked evaluation',
      lateBusy: true, busyCallsBeforeSubmit: 2, originalFireSubmits: submits, persistedCount: cold.todayRunCount,
      nextTick: 'dormant_no_signal', terminal: 'no_plan', businessEffects: 0, providerCalls: 0 }));
  } finally { release.resolve(); await observed; await runtime.stop(); }
});
