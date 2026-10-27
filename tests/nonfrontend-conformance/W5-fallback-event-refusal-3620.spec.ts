import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createEntityQuery } from '../../src/composition/entityQuery.js';
const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));

test('W5 3620 fallback drain waits refused original event append but does not certify its persistence', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  for (const reason of [new Error('original append refusal'), undefined]) {
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'fallback-event-refusal-')), projectKey = join(home, 'project'); await mkdir(projectKey);
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
    const entered = gate(), release = gate(), completed = gate(), events = new AlwaysOnEventStore(storage.paths), sink = new RuntimeEntityStore();
    const phases: string[] = []; let submits = 0, closes = 0, sessionKey = '', runId = '', applied = false, stopped = false;
    storage.eventStore = { async appendEvent(event) { phases.push(event.phase);
      if (event.phase === 'apply_started') { entered.resolve(); await release.promise; throw reason; }
      await events.appendEvent(event); completed.resolve();
    } };
    const overrides = new SessionConfigOverrides();
    const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: overrides, entityObservationSink: sink,
      alwaysOnStorageProvider: { create: () => storage }, agentGateway: {
        async *submitTurn(input) { submits++; sessionKey = input.sessionKey; runId = input.runId;
          yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
        async abortTurn() { assert.fail('No abort'); }, async closeSession() { closes++; },
      } });
    const applying = control.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' }).then(result => { applied = true; return result; });
    await entered.promise; await completed.promise;
    const rawStop = control.stop(); assert.equal(rawStop, control.stop()); const stopping = rawStop.then(() => { stopped = true; });
    try {
      await tick(); assert.equal(applied, false); assert.equal(stopped, false);
      assert.equal(submits, 1); assert.equal(closes, 1); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      assert.equal(overrides.get(sessionKey), undefined);
      assert.deepEqual((await events.readEvents()).map(event => event.phase), ['apply_completed']);
      release.resolve(); const result = await applying; await stopping;
      assert.equal(result.error, undefined); assert.equal(result.sessionKey, sessionKey);
      assert.deepEqual(phases.sort(), ['apply_completed', 'apply_started']);
      assert.deepEqual((await events.readEvents()).map(event => event.phase), ['apply_completed']);
      assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
      assert.equal(submits, 1); assert.equal(closes, 1);
      const query = createEntityQuery({ authorize: async input => ({ projectId: input.projectId!, sessionId: input.sessionId }), resolve: async scope => [sink.source(scope)] });
      const page = await query({ projectId: projectKey, sessionId: sessionKey, sourceId: 'runtime-live', entityType: 'always-on.phase', entityId: runId });
      assert.equal(page.records.length, 1); assert.equal(page.completeness, 'process_local');
      assert.equal((page.records[0].data.entityChange as { phase: string }).phase, 'confirmed');
      assert.ok(page.reasons.includes('memory_history_process_local'));
      assert.equal(page.reasons.includes('downstream_failed'), false);
    } finally { release.resolve(); await Promise.allSettled([applying, stopping]); await control.stop(); }
  }
});
