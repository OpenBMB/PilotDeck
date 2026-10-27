import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import type { RuntimeRecord } from '../../src/agent/runtime/observation/RuntimeObservation.js';

for (const outcome of ['completed', 'result_unknown'] as const) {
  test(`W5 native standalone AO direct sink refusal preserves ${outcome} settlement and cleanup`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    for (const reason of [new Error('direct AO observer refusal'), undefined]) {
      const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-direct-observer-'));
      const projectKey = join(home, 'project');
      const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
      const workspace = join(storage.paths.snapshotsDir, 'original');
      await mkdir(projectKey); await mkdir(workspace, { recursive: true });
      await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace,
        metadata: {} }, 'seed', 'cycle-1', new Date('2026-10-24T00:00:00Z'));
      const records: RuntimeRecord[] = [], closes: string[] = [], submits: string[] = [];
      const overrides = new SessionConfigOverrides();
      let applySession = '';
      const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: overrides,
        alwaysOnStorageProvider: { create: () => storage },
        entityObservationSink: { emit(record) { records.push(record); throw reason; } },
        agentGateway: { async *submitTurn(input) {
          applySession = input.sessionKey; submits.push(input.runId);
          assert.equal(overrides.get(input.sessionKey)?.cwd, projectKey);
          if (outcome === 'completed') yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
          else yield { type: 'error', code: 'result_unknown', message: 'Controlled uncertain apply', recoverable: false };
        }, async abortTurn() { assert.fail('No abort expected'); },
        async closeSession(input) { closes.push(input.sessionKey); } },
      });
      try {
        const result = await control.applyCycle({ projectKey, projectName: 'Original', workCycleId: 'cycle-1' });
        assert.equal(result.sessionKey, applySession); assert.ok(applySession);
        assert.deepEqual(result.error, outcome === 'completed' ? undefined
          : { code: 'result_unknown', message: 'Controlled uncertain apply' });
        await control.stop();
        assert.deepEqual(closes, [applySession]); assert.equal(submits.length, 1);
        assert.equal(overrides.get(applySession), undefined);
        assert.equal(existsSync(storage.paths.discoveryLockFile), false);
        assert.equal((await new WorkCycleStore(storage.paths).getRecord('cycle-1'))?.status,
          outcome === 'completed' ? 'active' : 'result_unknown');
        const events = await new AlwaysOnEventStore(storage.paths).readEvents();
        assert.deepEqual(events.map(event => event.phase).sort(), outcome === 'completed'
          ? ['apply_completed', 'apply_started'] : ['apply_started', 'run_failed']);
        assert.equal(new Set(events.map(event => event.runId)).size, 1);
        assert.equal(records.length, 1);
        const record = records[0];
        assert.equal(record.name, 'always-on.phase.settled');
        assert.equal(record.correlation.projectId, projectKey); assert.equal(record.correlation.sessionId, applySession);
        assert.equal(record.correlation.runId, submits[0]);
        assert.deepEqual(record.data.entityChange, {
          entity: { type: 'always-on.phase', id: submits[0], owner: 'always-on', scope: 'project' },
          action: outcome === 'completed' ? 'completed' : 'result_unknown',
          phase: outcome === 'completed' ? 'confirmed' : 'result_unknown',
        });
        await assert.rejects(control.applyCycle({ projectKey, projectName: 'Original', workCycleId: 'cycle-1' }), /draining or stopped/);
        assert.equal(submits.length, 1); assert.equal(records.length, 1); assert.equal(closes.length, 1);
        t.diagnostic(JSON.stringify({ outcome, reason: reason instanceof Error ? 'Error' : 'undefined',
          attemptedRecords: records.length, submits: submits.length, closes: closes.length,
          cycleStatus: outcome === 'completed' ? 'active' : 'result_unknown', lockPresent: false }));
      } finally { await control.stop(); }
    }
  });
}
