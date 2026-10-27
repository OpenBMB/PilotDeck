import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const { createSessionEntitySource } = await import(pathToFileURL(`${process.env.W8_REVIEW_F}/src/session/events/SessionEntitySource.ts`));
const scope = { projectId: '/original/project', sessionId: 'original-session' };
const entry = (sequence, type, fields = {}) => ({ sessionId: scope.sessionId, turnId: 'original-turn',
  entryId: `original-${sequence}`, sequence, createdAt: `2026-10-26T00:00:${String(sequence).padStart(2, '0')}.000Z`, type, ...fields });
const fixture = () => [entry(1, 'turn_started'), entry(2, 'plan_todo_plan_changed', { plan: '# Plan' }),
  entry(3, 'plan_todo_written', { mode: 'structured', merge: false, todos: [] }),
  entry(4, 'plan_todo_progressed', { toolName: 'write_file', runtimeCommit: { operationId: 'original-operation', receiptId: 'original-receipt', owner: 'transcript' } }),
  entry(5, 'assistant_message', { message: { role: 'assistant', content: 'done' } })];
const setup = (entries = fixture(), diagnostics = []) => {
  const state = { entries, diagnostics };
  const source = createSessionEntitySource({ scope, durability: 'durable', reader: { read: async () => state } });
  return { state, source, read: (fields = {}) => source.read({ scope, entityType: 'plan-todo', limit: 10, ...fields }) };
};

test('W8 F original identity and optional commit receipt remain exact and read-only', async () => {
  const { state, source, read } = setup(), before = structuredClone(state);
  assert.equal(source.publicId, 'session.entry+session.turn');
  assert.ok(source.entityTypes.includes('plan-todo'));
  const page = await read();
  assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete');
  assert.deepEqual(page.reasons, []); assert.equal(page.records.length, 3);
  for (const [index, record] of page.records.entries()) {
    const original = state.entries[index + 1], change = record.data.entityChange;
    assert.equal(record.eventId, `${source.id}:entry:${original.entryId}`);
    assert.equal(record.producerId, source.id); assert.equal(record.producerSequence, original.sequence);
    assert.equal(record.timestamp, original.createdAt);
    assert.deepEqual(record.data.source, { entryId: original.entryId, sequence: original.sequence, recordKind: original.type });
    assert.equal(record.correlation.sessionId, scope.sessionId); assert.equal(record.correlation.turnId, original.turnId);
    assert.equal(record.correlation.projectId, scope.projectId);
    assert.deepEqual(change.entity, { type: 'plan-todo', id: scope.sessionId, owner: 'session.transcript', scope: JSON.stringify(scope) });
    assert.equal(change.action, original.type); assert.equal(change.phase, 'confirmed');
    assert.equal(change.afterRevision, original.sequence);
    assert.equal(Object.hasOwn(change, 'receiptId'), index === 2);
    assert.equal(Object.hasOwn(record.correlation, 'operationId'), index === 2);
  }
  assert.equal(page.records[2].data.entityChange.receiptId, 'original-receipt');
  assert.equal(page.records[2].correlation.operationId, 'original-operation');
  assert.deepEqual(await read(), page); assert.deepEqual(state, before);
});

test('W8 F entity and operation filters isolate original facts', async () => {
  const { read } = setup();
  assert.equal((await read({ entityId: scope.sessionId })).records.length, 3);
  assert.equal((await read({ entityId: 'foreign' })).records.length, 0);
  const selected = await read({ entityId: scope.sessionId, operationId: 'original-operation' });
  assert.deepEqual(selected.records.map(record => record.producerSequence), [4]);
  assert.equal((await read({ operationId: 'missing' })).records.length, 0);
});

test('W8 F paging excludes later append and rejects rebinding or missing anchor', async () => {
  const { read, state } = setup();
  const first = await read({ limit: 1 }); assert.ok(first.nextCursor);
  state.entries.push(entry(6, 'plan_todo_progressed', { toolName: 'later' }));
  const second = await read({ limit: 1, cursor: first.nextCursor });
  const third = await read({ limit: 1, cursor: second.nextCursor });
  assert.deepEqual([first, second, third].flatMap(page => page.records.map(record => record.producerSequence)), [2, 3, 4]);
  assert.equal(third.nextCursor, undefined);
  assert.deepEqual((await read()).records.map(record => record.producerSequence), [2, 3, 4, 6]);
  for (const fields of [{ limit: 2 }, { entityId: scope.sessionId }, { operationId: 'original-operation' }, { entityType: 'session.entry' }]) {
    await assert.rejects(read({ limit: 1, cursor: first.nextCursor, ...fields }), /Invalid session source cursor/);
  }
  state.entries = state.entries.filter(row => row.sequence !== 5);
  const missing = await read({ limit: 1, cursor: first.nextCursor });
  assert.equal(missing.completeness, 'incomplete');
  assert.deepEqual(missing.reasons, ['session_cursor_anchor_missing']); assert.deepEqual(missing.records, []);
});

test('W8 F diagnostics, sequence and mapping gaps stay incomplete', async () => {
  const diagnostic = setup(fixture(), [{ line: 8, message: 'original read diagnostic' }]);
  assert.deepEqual((await diagnostic.read()).reasons, ['session_read_diagnostics']);
  const gap = setup(fixture().filter(row => row.sequence !== 3));
  const page = await gap.read();
  assert.equal(page.completeness, 'incomplete'); assert.ok(page.reasons.includes('session_sequence_gap'));
  const mappingEntries = fixture(); delete mappingEntries[1].entryId; mappingEntries[2].createdAt = 'invalid';
  const mapping = await setup(mappingEntries).read();
  assert.equal(mapping.completeness, 'incomplete'); assert.ok(mapping.reasons.includes('session_entry_mapping_gap'));
  assert.deepEqual(mapping.records.map(record => record.producerSequence), [4]);
});

test('W8 F scope, unsupported spelling, missing reader and invalid envelopes refuse explicitly', async () => {
  const { read } = setup();
  const unsupported = await read({ entityType: 'plan_todo' });
  assert.equal(unsupported.completeness, 'unavailable'); assert.deepEqual(unsupported.reasons, ['entity_type_not_supported']);
  for (const foreign of [{ ...scope, projectId: '/foreign' }, { ...scope, sessionId: 'foreign' }]) {
    await assert.rejects(read({ scope: foreign }), /scope mismatch/);
  }
  await assert.rejects(setup([entry(1, 'turn_started', { sessionId: 'foreign' })]).read(), /foreign scope/);
  const absent = createSessionEntitySource({ scope, durability: 'durable' });
  assert.deepEqual((await absent.read({ scope, limit: 1, entityType: 'plan-todo' })).reasons, ['session_source_unavailable']);
  for (const limit of [0, 1001, 1.5]) await assert.rejects(read({ limit }), /Invalid source page limit/);
  await assert.rejects(setup([entry(1, 'turn_started'), entry(1, 'plan_todo_progressed')]).read(), /increase strictly/);
});

test('W8 F B interaction caveats and adjacent session projections remain intact', async () => {
  const rows = fixture();
  rows.push(entry(6, 'question_started', { operationId: 'question-op', toolCallId: 'question-call', toolName: 'ask', questionCount: 1 }),
    entry(7, 'question_completed', { operationId: 'question-op', status: 'cancelled', questionCount: 1 }),
    entry(8, 'permission_started', { operationId: 'permission-op', toolCallId: 'permission-call', toolName: 'write', mode: 'default', step: 1 }));
  const { read } = setup(rows);
  const questions = await read({ entityType: 'interaction.question' });
  assert.equal(questions.completeness, 'incomplete');
  assert.deepEqual(questions.reasons, ['interaction_live_recovery_unavailable', 'question_cancelled_not_answered']);
  assert.deepEqual(questions.records.map(record => record.data.entityChange.phase), ['started', 'result_unknown']);
  assert.ok(questions.records.every(record => record.correlation.logicalCallId === 'question-call'));
  const permissions = await read({ entityType: 'permission.decision' });
  assert.equal(permissions.completeness, 'incomplete'); assert.deepEqual(permissions.reasons, ['interaction_live_recovery_unavailable']);
  assert.equal(permissions.records[0].correlation.logicalCallId, 'permission-call');
  const raw = await read({ entityType: 'session.entry' });
  assert.deepEqual(raw.records.slice(0, 3).map(record => record.data.entityChange.action), fixture().slice(1, 4).map(row => row.type));
  assert.ok(raw.records.every(record => record.data.entityId === record.data.source.entryId));
  const turns = await read({ entityType: 'session.turn' });
  assert.equal(turns.records[0].data.entityId, 'original-turn');
  assert.equal((await read()).completeness, 'complete');
});
