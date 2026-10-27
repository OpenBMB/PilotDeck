import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessionEntitySource } from '../../src/session/events/SessionEntitySource.js';
import type { AgentTranscriptEntry } from '../../src/session/transcript/TranscriptEntry.js';
import type { EntityChange } from '../../src/agent/runtime/observation/EntityTracking.js';

const scope = { projectId: '/project/original', sessionId: 'session-original' };
const entries: AgentTranscriptEntry[] = [
  { type: 'turn_started', sessionId: scope.sessionId, turnId: 'turn-original', sequence: 1,
    createdAt: '2026-10-26T00:00:01.000Z', entryId: 'entry-turn' },
  { type: 'plan_todo_plan_changed', sessionId: scope.sessionId, turnId: 'turn-original', sequence: 2,
    createdAt: '2026-10-26T00:00:02.000Z', entryId: 'entry-plan', plan: '# Original plan' },
  { type: 'plan_todo_written', sessionId: scope.sessionId, turnId: 'turn-original', sequence: 3,
    createdAt: '2026-10-26T00:00:03.000Z', entryId: 'entry-write', mode: 'structured', merge: false,
    todos: [{ id: 'todo', content: 'Original task', status: 'in_progress' }] },
  { type: 'plan_todo_progressed', sessionId: scope.sessionId, turnId: 'turn-original', sequence: 4,
    createdAt: '2026-10-26T00:00:04.000Z', entryId: 'entry-progress', toolName: 'write_file',
    runtimeCommit: { receiptId: 'receipt-progress', operationId: 'operation-progress', owner: 'transcript' } },
  { type: 'assistant_message', sessionId: scope.sessionId, turnId: 'turn-original', sequence: 5,
    createdAt: '2026-10-26T00:00:05.000Z', entryId: 'entry-message', message: { role: 'assistant', content: 'done' } as never },
];

test('session source projects committed native PlanTodo entries with original identities', async () => {
  const source = createSessionEntitySource({ scope, durability: 'durable', reader: { read: async () => ({ entries, diagnostics: [] }) as never } });
  const page = await source.read({ scope, entityType: 'plan-todo', limit: 2 });
  assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete');
  assert.deepEqual(page.records.map(record => change(record).action),
    ['plan_todo_plan_changed', 'plan_todo_written']);
  assert.deepEqual(page.records.map(record => record.producerSequence), [2, 3]);
  assert.deepEqual(page.records.map(record => change(record).entity), [
    { type: 'plan-todo', id: scope.sessionId, owner: 'session.transcript', scope: JSON.stringify(scope) },
    { type: 'plan-todo', id: scope.sessionId, owner: 'session.transcript', scope: JSON.stringify(scope) },
  ]);
  assert.equal(page.records[0]!.eventId, 'session-transcript:["/project/original","session-original"]:entry:entry-plan');
  assert.equal(page.records[0]!.timestamp, entries[1]!.createdAt);
  assert.equal(page.records[0]!.correlation.sessionId, scope.sessionId);
  assert.equal(page.records[0]!.correlation.turnId, 'turn-original');
  assert.ok(page.nextCursor);
  const next = await source.read({ scope, entityType: 'plan-todo', limit: 2, cursor: page.nextCursor });
  assert.deepEqual(next.records.map(record => change(record).action), ['plan_todo_progressed']);
  assert.equal(change(next.records[0]!).receiptId, 'receipt-progress');
  assert.equal(next.records[0]!.correlation.operationId, 'operation-progress');
});

function change(record: { data: Record<string, unknown> }): EntityChange {
  return record.data.entityChange as EntityChange;
}

test('session source keeps unsupported entity and foreign scope failures explicit', async () => {
  const source = createSessionEntitySource({ scope, durability: 'durable', reader: { read: async () => ({ entries, diagnostics: [] }) as never } });
  const unavailable = await source.read({ scope, entityType: 'plan_todo', limit: 10 });
  assert.equal(unavailable.completeness, 'unavailable');
  assert.deepEqual(unavailable.reasons, ['entity_type_not_supported']);
  await assert.rejects(source.read({ scope: { ...scope, sessionId: 'foreign' }, entityType: 'plan-todo', limit: 10 }), /scope mismatch/);
});
