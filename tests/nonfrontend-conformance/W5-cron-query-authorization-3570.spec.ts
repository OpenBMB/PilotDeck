import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createEntityQuery } from '../../src/composition/entityQuery.js';

test('W5 3570 native Cron cursor reauthorizes before source resolution and rejects changed actor without reading', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-page-authorization-')), projectKey = join(home, 'project');
  const sink = new RuntimeEntityStore(8), calls: string[] = [];
  const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), entityObservationSink: sink,
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  let effects = 0, actor: string | undefined, denied = false;
  const refusal = new Error('original host authorization refusal');
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('No turn'); }, async abortTurn() { effects++; assert.fail('No abort'); },
    async closeSession() { effects++; assert.fail('No session close'); } });
  try {
    const { task } = await runtime.createTask({ projectKey, message: 'original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    assert.equal((await runtime.updateTask({ projectKey, taskId: task.taskId, expectedRevision: 0, message: 'second', schedule: task.schedule })).updated, true);
    const scope = { projectId: projectKey, sessionId: task.sessionKey };
    const query = createEntityQuery({ authorize: async input => {
      calls.push('authorize'); assert.ok(Object.isFrozen(input));
      if (denied) throw refusal;
      return actor === undefined ? scope : { ...scope, actorId: actor };
    }, resolve: async bound => {
      calls.push('resolve'); assert.ok(Object.isFrozen(bound)); const source = sink.source(bound);
      return [{ ...source, read: async request => { calls.push('read'); return source.read(request); } }];
    } });
    const input = { ...scope, sourceId: 'runtime-live', entityType: 'cron.task', entityId: task.taskId, limit: 1 };
    const file = resolveCronPaths({ pilotHome: home, projectKey }).tasksFile;
    const snapshot = async () => ({ bytes: await readFile(file, 'utf8'), mtime: (await stat(file)).mtimeMs });
    const before = await snapshot(), records = sink.query(input).records;
    const first = await query(input); assert.ok(first.nextCursor); assert.deepEqual(calls.splice(0), ['authorize', 'resolve', 'read']);
    denied = true;
    await assert.rejects(query({ ...input, cursor: first.nextCursor }), error => error === refusal);
    assert.deepEqual(calls.splice(0), ['authorize']);
    denied = false; actor = 'different-host-actor';
    await assert.rejects(query({ ...input, cursor: first.nextCursor }), error => (error as { code?: string }).code === 'ENTITY_CURSOR_UNAVAILABLE');
    assert.deepEqual(calls.splice(0), ['authorize']);
    actor = undefined;
    const second = await query({ ...input, cursor: first.nextCursor });
    assert.deepEqual(calls.splice(0), ['authorize', 'resolve', 'read']);
    assert.equal(second.nextCursor, undefined); assert.equal(second.records.length, 1);
    assert.equal((second.records[0].data.entityChange as { afterRevision: number }).afterRevision, 1);
    assert.equal(second.durability, 'memory'); assert.equal(second.completeness, 'process_local');
    assert.ok(second.reasons.includes('memory_history_process_local'));
    assert.deepEqual(await snapshot(), before); assert.deepEqual(sink.query(input).records, records); assert.equal(effects, 0);
  } finally { await runtime.stop(); }
});
