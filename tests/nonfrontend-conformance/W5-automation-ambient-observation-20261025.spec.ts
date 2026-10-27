import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { RuntimeObservation, type RuntimeRecord } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-25T00:00:00Z');
function observation(projectId: string, records: RuntimeRecord[]) {
  return new RuntimeObservation({ traceId: 'request-trace', spanId: 'request-span', projectId,
    sessionId: 'cli:caller', runId: 'caller-run', operationId: 'caller-operation', requestId: 'caller-request' },
  { emit(record) { records.push(record); } });
}

test('W5 native Cron ambient versus explicit sink correlation remains distinct from committed task identity', async t => {
  for (const explicit of [false, true]) {
    const home: string = await mkdtemp(join(root!, 'cron-ambient-')), projectKey = join(home, 'project');
    const ambientRecords: RuntimeRecord[] = [], domainRecords: RuntimeRecord[] = [];
    const ambient = observation(projectKey, ambientRecords);
    const runtime: CronRuntime = new CronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), now: () => now,
      uuid: () => 'original-task', skipToolCreation: true,
      ...(explicit ? { entityObservationSink: { emit(record: RuntimeRecord) { domainRecords.push(record); } } } : {}),
      logger: { info() {}, warn() {} } });
    try {
      const { task } = await ambient.run(() => runtime.createTask({ projectKey, sessionKey: 'cli:caller', message: 'Original',
        schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } }));
      const edit = { taskId: task.taskId, projectKey, expectedRevision: 0, message: 'Updated', schedule: task.schedule };
      const updated = await ambient.run(() => runtime.updateTask(edit)); assert.equal(updated.updated, true);
      const cold = new CronTaskStore(runtime.paths), record = await cold.getTask(task.taskId);
      assert.equal(record?.revision, 1); assert.equal(record?.message, 'Updated');
      const before = await readFile(runtime.paths.tasksFile);
      assert.deepEqual(await ambient.run(() => runtime.updateTask(edit)), { updated: false, reason: 'conflict' });
      const mtime = (await stat(runtime.paths.tasksFile)).mtimeMs;
      const records = explicit ? domainRecords : ambientRecords;
      assert.equal(records.length, 2); assert.equal(explicit ? ambientRecords.length : domainRecords.length, 0);
      assert.deepEqual(records.map(r => r.data.entityChange), [0, 1].map((revision, index) => ({
        entity: { type: 'cron.task', id: task.taskId, owner: 'cron', scope: 'project' },
        action: index ? 'updated' : 'created', phase: 'confirmed', afterRevision: revision,
      })));
      for (const r of records) {
        assert.equal(r.correlation.projectId, projectKey);
        assert.equal(r.correlation.sessionId, explicit ? task.sessionKey : 'cli:caller');
        assert.equal(r.correlation.runId, explicit ? undefined : 'caller-run');
        assert.equal(r.correlation.operationId, explicit ? undefined : 'caller-operation');
        assert.equal(r.correlation.requestId, explicit ? undefined : 'caller-request');
        if (!explicit) { assert.equal(r.correlation.traceId, 'request-trace'); assert.equal(r.correlation.spanId, 'request-span'); }
        else { assert.notEqual(r.correlation.traceId, 'request-trace'); assert.notEqual(r.correlation.spanId, 'request-span'); }
      }
      if (!explicit) { assert.equal(records[0].producerId, records[1].producerId); assert.deepEqual(records.map(r => r.producerSequence), [1, 2]); }
      else assert.notEqual(records[0].producerId, records[1].producerId);
      await runtime.stop(); assert.equal(records.length, 2);
      assert.ok((await readFile(runtime.paths.tasksFile)).equals(before)); assert.equal((await stat(runtime.paths.tasksFile)).mtimeMs, mtime);
      t.diagnostic(JSON.stringify({ explicit, correlationSession: records[0].correlation.sessionId, taskSession: task.sessionKey,
        correlationRun: records[0].correlation.runId, domainTask: task.taskId, records: records.length }));
    } finally { await runtime.stop(); }
  }
});

test('W5 native standalone AO ambient versus explicit settled correlation preserves exact durable apply identity', async t => {
  for (const explicit of [false, true]) {
    const home = await mkdtemp(join(root!, 'ao-ambient-')), projectKey = join(home, 'project');
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', now);
    const ambientRecords: RuntimeRecord[] = [], domainRecords: RuntimeRecord[] = [];
    const ambient = observation(projectKey, ambientRecords), overrides = new SessionConfigOverrides();
    let runId = '', sessionKey = ''; const closes: string[] = [];
    const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: overrides,
      alwaysOnStorageProvider: { create: () => storage },
      ...(explicit ? { entityObservationSink: { emit(record: RuntimeRecord) { domainRecords.push(record); } } } : {}),
      agentGateway: { async *submitTurn(input) { runId = input.runId; sessionKey = input.sessionKey;
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
        async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } } });
    try {
      const result = await ambient.run(() => control.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' }));
      assert.equal(result.error, undefined); assert.equal(result.sessionKey, sessionKey); assert.ok(runId);
      await control.stop(); assert.deepEqual(closes, [sessionKey]); assert.equal(overrides.get(sessionKey), undefined);
      const records = explicit ? domainRecords : ambientRecords;
      assert.equal(records.length, 1); assert.equal(explicit ? ambientRecords.length : domainRecords.length, 0);
      const record = records[0]; assert.equal(record.name, 'always-on.phase.settled');
      assert.deepEqual(record.data.entityChange, { entity: { type: 'always-on.phase', id: runId, owner: 'always-on', scope: 'project' }, action: 'completed', phase: 'confirmed' });
      assert.equal(record.correlation.projectId, projectKey);
      assert.equal(record.correlation.sessionId, explicit ? sessionKey : 'cli:caller');
      assert.equal(record.correlation.runId, explicit ? runId : 'caller-run');
      assert.equal(record.correlation.operationId, explicit ? undefined : 'caller-operation');
      assert.equal(record.correlation.requestId, explicit ? undefined : 'caller-request');
      if (!explicit) { assert.equal(record.correlation.traceId, 'request-trace'); assert.equal(record.correlation.spanId, 'request-span'); }
      else assert.notEqual(record.correlation.traceId, 'request-trace');
      const events = await new AlwaysOnEventStore(storage.paths).readEvents(); assert.equal(events.length, 2);
      assert.ok(runId.endsWith('.apply'));
      assert.ok(events.every(event => event.runId + '.apply' === runId));
      assert.deepEqual(events.map(event => event.phase).sort(), ['apply_completed', 'apply_started']);
      assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
      t.diagnostic(JSON.stringify({ explicit, correlationSession: record.correlation.sessionId, domainSession: sessionKey,
        correlationRun: record.correlation.runId, domainRun: runId, durableEvents: events.length, closes: closes.length }));
    } finally { await control.stop(); }
  }
});
