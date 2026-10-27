import assert from 'node:assert/strict';
import test from 'node:test';
import { createStaffDeckPublishRoute } from '../../ui/server/staffdeck-publish-route.js';

const owner = { tenantId: 'tenant', actorUserId: 'actor', agentId: 'agent', credentialId: 'credential' };
const binding = { enabled: true, definitionsPath: '/tmp/w8-deferred-definitions.json', defaultSopId: 'sop',
  discoveryAgentId: 'agent', discoveryEndpoint: 'http://fixture.invalid/api/v1' };
const management = { agentId: 'agent', endpoint: binding.discoveryEndpoint };
const publication = { status: 201, body: { sop: { id: 'sop', skill_id: 'sop', version: '2', status: 'published',
  content: { skill_id: 'sop', version: '2' } } } };
const deferral = { status: 'deferred', restartRequired: false, deferredUntil: 'next-runtime' };

function fixture(receipt) {
  let receipts = { receipts: {} };
  let refreshes = 0;
  const options = {
    getGateway: async () => ({ reloadExtensions: async () => { refreshes++; return receipt; } }),
    bundleStore: { read: async () => ({ sops: [{ id: 'sop' }] }), write: async () => {} },
    receiptStore: { read: async () => structuredClone(receipts), write: async (_path, value) => { receipts = structuredClone(value); } },
  };
  return { route: createStaffDeckPublishRoute(options), restart: () => createStaffDeckPublishRoute(options),
    refreshes: () => refreshes };
}

test('W8 publish preserves actual aggregate deferral in response and retained receipt', async () => {
  const upstream = { reloaded: true, activation: structuredClone(deferral) };
  const f = fixture(upstream);
  const result = await f.route.publish({ binding, management, owner, sopId: 'sop', publish: async () => publication });
  assert.deepEqual(result.runtime.activation, deferral);
  assert.equal(result.status, 201);
  assert.equal(result.body, publication.body);
  assert.equal(result.runtime.effective, false);
  assert.equal(result.runtime.status, 'awaiting-runtime-observation');
  assert.equal(result.runtime.receiptPersisted, true);
  upstream.activation.status = 'published';
  assert.deepEqual(result.runtime.activation, deferral);
  const stored = (await f.restart().read({ binding, management, owner })).receipts[0];
  assert.deepEqual(stored.activation, deferral);
  assert.equal(stored.effective, false);
  assert.equal(f.refreshes(), 1);
});

test('W8 archive preserves aggregate deferral without inventing generation or scope', async () => {
  const f = fixture({ reloaded: true, activation: deferral });
  const result = await f.route.archive({ binding, management, owner, sopId: 'sop',
    archive: async () => ({ status: 200, body: { id: 'sop', status: 'archived' } }) });
  assert.deepEqual(result.runtime.activation, deferral);
  assert.equal(result.runtime.effective, false);
  assert.equal(f.refreshes(), 1);
});

test('W8 old hosts without activation retain absent activation', async () => {
  const f = fixture({ reloaded: true });
  const result = await f.route.publish({ binding, management, owner, sopId: 'sop', publish: async () => publication });
  assert.equal(Object.hasOwn(result.runtime, 'activation'), false);
  assert.equal(result.runtime.refreshRequested, true);
  assert.equal(result.runtime.effective, false);
});

test('W8 rejected refresh cannot publish activation as an acknowledged outcome', async () => {
  const f = fixture({ reloaded: false, activation: deferral });
  const result = await f.route.publish({ binding, management, owner, sopId: 'sop', publish: async () => publication });
  assert.equal(Object.hasOwn(result.runtime, 'activation'), false);
  assert.equal(result.runtime.status, 'failed');
  assert.equal(result.runtime.refreshRequested, false);
  assert.equal(result.runtime.failure.code, 'SOP_RUNTIME_REFRESH_REJECTED');
  assert.equal(result.body, publication.body);
});

test('W8 projects only existing activation fields and keeps project generation identity unchanged', async () => {
  const activation = { ...deferral, generations: [{ projectKey: '/fixture/project', generationId: 'project-generation' }],
    pluginGeneration: 42, stillBoundScopes: ['invented'] };
  const f = fixture({ reloaded: true, activation });
  const result = await f.route.publish({ binding, management, owner, sopId: 'sop', publish: async () => publication });
  assert.deepEqual(result.runtime.activation, { ...deferral, generations: activation.generations });
  assert.notEqual(result.runtime.activation.generations, activation.generations);
});
