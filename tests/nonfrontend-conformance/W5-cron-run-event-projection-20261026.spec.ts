import assert from 'node:assert/strict';
import { appendFile, mkdtemp, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { isEntityChange } from '../../src/agent/runtime/observation/EntityTracking.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { createCronEntitySource } from '../../src/cron/storage/CronEntitySource.js';
import { cronRunEventsPath, resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

test('W5 Cron run-event source preserves original order/identity and refuses missing, corrupt, truncated and mismatched facts', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'cron-event-controls-'));
  const scope = { projectId: join(home, 'project'), sessionId: 'cron:original' };
  const paths = resolveCronPaths({ pilotHome: home, projectKey: scope.projectId }), store = new CronTaskStore(paths);
  const run = { schemaVersion: 1 as const, runId: 'original/run:1', taskId: 'original-task', sessionKey: scope.sessionId,
    projectKey: scope.projectId, startedAt: '2026-10-20T00:00:00.000Z', finishedAt: '2026-10-20T00:01:00.000Z', outcome: 'completed' as const };
  await store.appendRun(run);
  await store.appendRunEvent(run.runId, { type: 'turn_started', runId: run.runId });
  await store.appendRunEvent(run.runId, { type: 'assistant_text_delta', text: 'PRIVATE_BODY' });
  await store.appendRunEvent(run.runId, { type: 'turn_completed', usage: {} as any, finishReason: 'completed', resultType: 'success' });
  const source = () => createCronEntitySource({ paths, scope });
  const query = { scope, entityType: 'cron.run.event', operationId: run.runId, limit: 100 };
  const file = cronRunEventsPath(paths, run.runId), bytes = await readFile(file), mtime = (await stat(file, { bigint: true })).mtimeNs;
  const page = await source().read(query);
  assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete');
  assert.equal(page.records.length, 3);
  const changes = page.records.map(record => {
    const change = record.data.entityChange;
    assert.ok(isEntityChange(change));
    return change;
  });
  assert.deepEqual(changes.map(change => change.action), ['turn_started', 'assistant_text_delta', 'turn_completed']);
  assert.deepEqual(page.records.map(r => r.producerSequence), [1, 2, 3]);
  assert.deepEqual(changes.map(change => change.phase), ['started', 'started', 'confirmed']);
  assert.ok(page.records.every(r => r.timestamp === run.startedAt && r.correlation.operationId === run.runId));
  assert.equal(new Set(page.records.map(r => r.eventId)).size, 3);
  assert.ok(page.records.every((r, i) => r.eventId.endsWith(':run-event:original%2Frun%3A1:' + (i + 1))));
  assert.ok(!JSON.stringify(page).includes('PRIVATE_BODY'));
  assert.deepEqual(await source().read(query), page);
  assert.deepEqual(await readFile(file), bytes); assert.equal((await stat(file, { bigint: true })).mtimeNs, mtime);
  const limited = await source().read({ ...query, limit: 2 });
  assert.equal(limited.completeness, 'incomplete'); assert.deepEqual(limited.reasons, ['cron_history_limit']);
  assert.deepEqual(limited.records, page.records.slice(0, 2));
  const cursor = await source().read({ ...query, cursor: 'unsupported' });
  assert.equal(cursor.completeness, 'incomplete'); assert.deepEqual(cursor.reasons, ['cron_cursor_not_supported']); assert.deepEqual(cursor.records, []);
  assert.deepEqual((await source().read({ ...query, operationId: 'other-run' })).records, []);
  const otherScope = { ...scope, sessionId: 'cron:other' };
  assert.deepEqual((await createCronEntitySource({ paths, scope: otherScope }).read({ ...query, scope: otherScope })).records, []);
  assert.throws(() => createCronEntitySource({ paths, scope: { ...scope, projectId: join(home, 'foreign') } }), /project scope mismatch/);
  const gap = async () => {
    const before = await readFile(file).catch(() => null), page = await source().read(query);
    assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'incomplete');
    assert.deepEqual(page.reasons, ['cron_source_incomplete']); assert.deepEqual(page.records, []);
    assert.deepEqual(await readFile(file).catch(() => null), before);
  };
  await unlink(file); await gap();
  await writeFile(file, ''); await gap();
  await writeFile(file, bytes.subarray(0, bytes.length - 1)); await gap();
  await writeFile(file, bytes); await appendFile(file, '{broken}\n'); await gap();
  await writeFile(file, JSON.stringify({ schemaVersion: 2, runId: run.runId, event: { type: 'turn_started' } }) + '\n'); await gap();
  await writeFile(file, JSON.stringify({ schemaVersion: 1, runId: 'foreign-run', event: { type: 'turn_started' } }) + '\n'); await gap();
  await writeFile(file, JSON.stringify({ schemaVersion: 1, runId: run.runId, event: { type: 'turn_started', runId: 'foreign-run' } }) + '\n'); await gap();
  await writeFile(file, bytes);
  assert.deepEqual(await source().read(query), page);
  const foreignRun = { ...run, runId: 'foreign-project-run', projectKey: join(home, 'foreign') };
  await writeFile(paths.runHistoryFile, JSON.stringify(foreignRun) + '\n');
  assert.deepEqual((await source().read({ ...query, operationId: foreignRun.runId })).records, []);
  await writeFile(paths.runHistoryFile, [run, ...Array.from({ length: 1001 }, (_, i) => ({ ...run, runId: 'other-' + i, sessionKey: 'cron:other' }))]
    .map(row => JSON.stringify(row) + '\n').join(''));
  const capped = await source().read(query);
  assert.equal(capped.completeness, 'incomplete'); assert.deepEqual(capped.reasons, ['cron_history_limit']);
  assert.deepEqual(capped.records, []);
});

