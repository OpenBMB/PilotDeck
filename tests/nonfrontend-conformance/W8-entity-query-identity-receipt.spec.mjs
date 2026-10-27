import assert from 'node:assert/strict';
import test from 'node:test';
import { createEntityQuery } from '../../src/composition/entityQuery.ts';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.ts';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.ts';

test('W8 entity query preserves authorized type/id/owner/scope identity', async () => {
  const scope = { projectId: 'w8-project', sessionId: 'w8-session', actorId: 'w8-actor' };
  const store = new RuntimeEntityStore();
  new RuntimeObservation(scope, store).record('mutation', 'w8.entity.changed', {
    entityChange: {
      entity: { type: 'web.module', id: 'module-1', owner: 'web-host', scope: 'project' },
      action: 'selected', phase: 'confirmed',
    },
  });
  const query = createEntityQuery({
    authorize: async input => {
      assert.deepEqual(input, { ...scope, entityType: 'web.module', entityId: 'module-1', limit: 10 });
      return scope;
    },
    resolve: async authorized => [store.source(authorized)],
  });

  const page = await query({ ...scope, entityType: 'web.module', entityId: 'module-1', limit: 10 });
  assert.equal(page.records.length, 1);
  assert.equal(page.completeness, 'process_local');
  assert.equal(page.records[0].data.entityChange.entity.type, 'web.module');
  assert.equal(page.records[0].data.entityChange.entity.id, 'module-1');
  assert.equal(page.records[0].data.entityChange.entity.owner, 'web-host');
  assert.equal(page.records[0].data.entityChange.entity.scope, 'authorized-session');
});

test('W8 entity query rejects a source record outside the authorized scope', async () => {
  const scope = { projectId: 'w8-project', sessionId: 'w8-session' };
  const foreign = new RuntimeEntityStore();
  new RuntimeObservation({ projectId: 'foreign-project', sessionId: 'w8-session' }, foreign).record('mutation', 'foreign.entity', {
    entityChange: { entity: { type: 'web.module', id: 'foreign', owner: 'foreign', scope: 'project' }, action: 'selected', phase: 'confirmed' },
  });
  const query = createEntityQuery({
    authorize: async () => scope,
    resolve: async () => [foreign.source({ projectId: 'foreign-project', sessionId: 'w8-session' })],
  });
  await assert.rejects(query({ ...scope, entityType: 'web.module' }), /scope or identity conflict/);
});
