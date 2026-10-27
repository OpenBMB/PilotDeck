import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createEntityQuery } from '../../src/composition/entityQuery.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 3380 native Cron producer live pages retain original anchor and report evicted cursor without history mutation', async () => {
  const home = await mkdtemp(join(root!, 'cron-live-pages-')), projectKey = join(home, 'project');
  const sink = new RuntimeEntityStore(4), now = new Date('2026-10-23T00:00:00Z');
  const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
    entityObservationSink: sink, now: () => now, uuid: () => 'original-task', skipToolCreation: true, logger: { info() {}, warn() {} } });
  let effects = 0, authorizations = 0;
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('No turn expected'); },
    async abortTurn() { effects++; assert.fail('No abort expected'); }, async closeSession() {} });
  try {
    const { task } = await runtime.createTask({ projectKey, message: 'original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    const update = async (revision: number) => {
      const result = await runtime.updateTask({ taskId: task.taskId, projectKey, expectedRevision: revision,
        message: 'revision-' + (revision + 1), schedule: task.schedule });
      assert.equal(result.updated, true);
    };
    await update(0); await update(1);
    const scope = { projectId: projectKey, sessionId: task.sessionKey };
    const query = createEntityQuery({ authorize: async input => {
      authorizations++; assert.equal(input.projectId, projectKey); assert.equal(input.sessionId, task.sessionKey); return scope;
    }, resolve: async bound => [sink.source(bound)] });
    const input = { ...scope, sourceId: 'runtime-live', entityType: 'cron.task', entityId: task.taskId, limit: 1 };
    const first = await query(input); assert.ok(first.nextCursor); assert.equal(first.durability, 'memory');
    assert.equal(first.completeness, 'process_local'); assert.ok(first.reasons.includes('memory_history_process_local'));
    assert.equal((first.records[0].data.entityChange as { afterRevision?: number }).afterRevision, 0);
    const next = { ...input, cursor: first.nextCursor }, second = await query(next); assert.ok(second.nextCursor);
    await update(2);
    const paths = resolveCronPaths({ pilotHome: home, projectKey });
    const snapshot = async () => ({ bytes: await readFile(paths.tasksFile, 'utf8'), mtime: (await stat(paths.tasksFile)).mtimeMs });
    const before = await snapshot(), recordsBefore = sink.query(input).records;
    const replayed = await query(next);
    assert.deepEqual({ ...replayed, nextCursor: undefined }, { ...second, nextCursor: undefined });
    const third = await query({ ...input, cursor: second.nextCursor });
    assert.equal((third.records[0].data.entityChange as { afterRevision?: number }).afterRevision, 2);
    assert.equal(third.nextCursor, undefined, 'New revision3 stays outside the original anchored page chain');
    assert.deepEqual([first, second, third].flatMap(p => p.records.map(r => r.eventId)), recordsBefore.slice(0, 3).map(r => r.eventId));
    await assert.rejects(query({ ...next, limit: 2 }), error => (error as { code?: string }).code === 'ENTITY_CURSOR_UNAVAILABLE');
    assert.deepEqual(sink.query(input).records, recordsBefore); assert.deepEqual(await snapshot(), before); assert.equal(effects, 0);
    await update(3);
    const afterEviction = await snapshot(), lost = await query(next);
    assert.equal(lost.durability, 'memory'); assert.equal(lost.completeness, 'incomplete'); assert.deepEqual(lost.records, []);
    assert.ok(lost.reasons.includes('memory_cursor_history_lost')); assert.ok(lost.reasons.includes('buffer_overflow'));
    assert.deepEqual(await snapshot(), afterEviction); assert.equal(effects, 0); assert.equal(authorizations, 6);
  } finally { await runtime.stop(); }
});
