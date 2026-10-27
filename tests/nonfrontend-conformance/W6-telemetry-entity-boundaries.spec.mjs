import assert from 'node:assert/strict';
import test from 'node:test';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.ts';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import { createEntityQuery } from '../../src/composition/entityQuery.ts';
import { TelemetryObserverRegistry } from '../../src/telemetry/TelemetryObserverRegistry.ts';

test('W6 native telemetry entity pages reauthorize, anchor snapshots and expose retention loss', async () => {
  const scope = { projectId: '/tmp/w6-telemetry-entity-project', sessionId: '$project', actorId: 'actor-a' };
  let emitted = 0;
  const store = new RuntimeEntityStore(4, { emit() { emitted++; } });
  const registry = new TelemetryObserverRegistry({ observation: new RuntimeObservation(scope, store) });
  let actor = scope.actorId;
  let allowed = true;
  let authorized = 0;
  let resolved = 0;
  let reads = 0;
  const query = createEntityQuery({
    authorize: async input => {
      authorized++;
      if (!allowed || input.projectId !== scope.projectId || input.sessionId !== scope.sessionId) {
        throw Object.assign(new Error('controlled scope denied'), { code: 'ENTITY_SCOPE_DENIED' });
      }
      return { ...scope, actorId: actor };
    },
    resolve: async bound => {
      resolved++;
      const source = store.source(bound);
      return [{ ...source, read: request => { reads++; return source.read(request); } }];
    },
  });
  const input = { projectId: scope.projectId, sessionId: scope.sessionId,
    sourceId: 'runtime-live', entityType: 'telemetry.observer', limit: 1 };
  const ids = page => page.records.map(row => row.data.entityChange.entity.id);
  try {
    for (const name of ['one', 'two', 'three']) registry.register(name, { observe() {} });
    const first = await query(input);
    assert.deepEqual(ids(first), ['one:1']);
    assert.equal(first.durability, 'memory');
    assert.equal(first.completeness, 'process_local');
    assert.ok(first.reasons.includes('memory_history_process_local'));
    assert.ok(first.nextCursor);
    const next = { ...input, cursor: first.nextCursor };
    const second = await query(next);
    assert.deepEqual(ids(second), ['two:2']);
    registry.register('four', { observe() {} });
    const replayed = await query(next);
    assert.deepEqual(replayed.records, second.records);
    const third = await query({ ...input, cursor: second.nextCursor });
    assert.deepEqual(ids(third), ['three:3']);
    assert.equal(third.nextCursor, undefined, 'new registrations do not extend an anchored page chain');
    assert.doesNotMatch(JSON.stringify(first), /w6-telemetry-entity-project|actor-a/);
    assert.equal(first.records[0].data.entityChange.entity.scope, 'authorized-session');
    const beforeDenied = { resolved, reads, emitted };
    allowed = false;
    await assert.rejects(query(next), { code: 'ENTITY_SCOPE_DENIED' });
    allowed = true;
    actor = 'actor-b';
    await assert.rejects(query(next), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
    actor = scope.actorId;
    await assert.rejects(query({ ...next, limit: 2 }), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
    await assert.rejects(query({ ...next, sessionId: 'foreign' }), { code: 'ENTITY_SCOPE_DENIED' });
    assert.deepEqual({ resolved, reads, emitted }, beforeDenied);
    assert.equal(authorized, 8, 'every attempted page is authorized, including rejected cursors');
    registry.register('five', { observe() {} });
    registry.register('six', { observe() {} });
    const lost = await query(next);
    assert.deepEqual(lost.records, []);
    assert.equal(lost.completeness, 'incomplete');
    assert.ok(lost.reasons.includes('buffer_overflow'));
    assert.ok(lost.reasons.includes('memory_cursor_history_lost'));
    const retained = await query({ ...input, limit: 10 });
    assert.deepEqual(ids(retained), ['three:3', 'four:4', 'five:5', 'six:6']);
    assert.equal(retained.completeness, 'incomplete');
    assert.ok(retained.reasons.includes('buffer_overflow'));
    assert.equal(emitted, 6, 'all query paths leave the original observer history unchanged');
    assert.equal(registry.size, 6);
    const coldStore = new RuntimeEntityStore(4);
    const coldQuery = createEntityQuery({ authorize: async () => scope,
      resolve: async bound => [coldStore.source(bound)] });
    await assert.rejects(coldQuery(next), { code: 'ENTITY_CURSOR_UNAVAILABLE' });
    const cold = await coldQuery(input);
    assert.deepEqual(cold.records, []);
    assert.equal(cold.completeness, 'unavailable');
    assert.ok(cold.reasons.includes('entity_history_unavailable'));
    console.log('W6_TELEMETRY_ENTITY ' + JSON.stringify({ nativeRegistrations: 6, capacity: 4,
      anchoredIds: [...ids(first), ...ids(second), ...ids(third)], retainedIds: ids(retained),
      deniedBeforeRead: 4, authorized, resolved, reads, emitted,
      lostReasons: lost.reasons, coldCompleteness: cold.completeness,
      boundary: 'Actual registry/store/query composition with controlled authorizer; fresh instances are not a new OS process or deployed Gateway identity/receiver retention proof.' }));
  } finally { await registry.dispose(); }
});
