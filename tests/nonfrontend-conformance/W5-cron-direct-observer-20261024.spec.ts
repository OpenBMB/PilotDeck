import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import type { RuntimeRecord } from '../../src/agent/runtime/observation/RuntimeObservation.js';

test('W5 native Cron direct throwing observation sink preserves committed create update and stale conflict results', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  for (const reason of [new Error('direct sink refusal'), undefined]) {
    const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-direct-observer-'));
    const projectKey = join(home, 'project'), records: RuntimeRecord[] = [], closes: string[] = [];
    const overrides = new SessionConfigOverrides(); let effects = 0;
    const runtime: CronRuntime = new CronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
      now: () => new Date('2026-10-24T00:00:00Z'), uuid: () => 'task-1', sessionOverrides: overrides,
      entityObservationSink: { emit(record) { records.push(record); throw reason; } }, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; },
      async closeSession(input: { sessionKey: string }) { closes.push(input.sessionKey); } });
    try {
      const created = await runtime.createTask({ projectKey, message: 'Original',
        schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
      const cold: CronTaskStore = new CronTaskStore(runtime.paths);
      assert.equal((await cold.getTask(created.task.taskId))?.revision, 0);
      const command = { taskId: created.task.taskId, projectKey, expectedRevision: 0, message: 'Updated',
        schedule: { type: 'once' as const, runAt: '2099-02-01T00:00:00Z' } };
      const updated = await runtime.updateTask(command);
      assert.equal(updated.updated, true);
      const persisted = await cold.getTask(created.task.taskId);
      assert.equal(persisted?.message, 'Updated'); assert.equal(persisted?.revision, 1);
      assert.deepEqual(await runtime.updateTask(command), { updated: false, reason: 'conflict' });
      assert.deepEqual(await cold.getTask(created.task.taskId), persisted);
      assert.equal(records.length, 2);
      assert.deepEqual(records.map(record => record.data.entityChange), [
        { entity: { type: 'cron.task', id: created.task.taskId, owner: 'cron', scope: 'project' }, action: 'created', phase: 'confirmed', afterRevision: 0 },
        { entity: { type: 'cron.task', id: created.task.taskId, owner: 'cron', scope: 'project' }, action: 'updated', phase: 'confirmed', afterRevision: 1 },
      ]);
      assert.ok(records.every(record => record.name === 'cron.task.changed' && record.correlation.projectId === projectKey
        && record.correlation.sessionId === created.task.sessionKey));
      await runtime.stop();
      assert.deepEqual(closes, [created.task.sessionKey]); assert.equal(overrides.get(created.task.sessionKey), undefined);
      assert.equal(effects, 0); assert.deepEqual(await cold.listRuns(), []);
      assert.equal((await cold.listTasks()).length, 1); assert.equal(records.length, 2);
      t.diagnostic(JSON.stringify({ reason: reason instanceof Error ? 'Error' : 'undefined',
        observationsAttempted: records.length, createRevision: 0, updateRevision: 1, staleResult: 'conflict', closes: 1, effects }));
    } finally { await runtime.stop(); }
  }
});
