import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { SopStateStore } from '../../src/sop/staffdeck/SopStateStore.js';
import { PortableSopRuntimeClient, projectRuntimeState } from '../../src/sop/staffdeck/PortableSopRuntimeClient.js';

test('SOP remote revision rejection preserves selected state and host durable reply without transition fallback', async () => {
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'sop-remote-'));
  const state = { session_id: 'session', sop_id: 'sop', sop_version: '1', active_node_id: 'wait',
    slots: { original: true }, pending_wait: { kind: 'external_task', wait_id: 'wait', node_id: 'wait' },
    status: 'waiting_external_task', revision: 7, metadata: { original: true } };
  const definition = { sop_id: 'sop', version: '1', content: { nodes: [{ node_id: 'wait' }] } };
  let mutations = 0;
  const runtime = new PortableSopRuntimeClient('http://original-runtime', { fetch: async (_url, options) => {
    if (options.method === 'GET') return Response.json({ ok: true, state, definition });
    mutations++;
    const input = JSON.parse(options.body); assert.equal(input.expectedRevision, 7);
    return Response.json({ protocolVersion: '3.0', requestId: input.requestId, ok: false,
      error: { code: 'SOP_REVISION_CONFLICT', message: 'Original remote CAS rejected' } }, { status: 409 });
  } });
  const store = new SopStateStore(root, runtime);
  const initial = await store.status('session');
  const result = { status: 'awaiting_user', replyFragment: 'Original reply', slotUpdates: {}, events: [] };
  const bundle = { sops: [{ id: 'sop', version: '1', content: definition.content }] };
  await store.commitSubmission('session', bundle, projectRuntimeState(state), 7, 'reply-turn', result);
  await store.markReplyDurable('session', 'reply-turn');
  await assert.rejects(store.resume({ sessionId: 'session', requestId: 'original', waitId: 'wait',
    expectedRevision: 7, source: 'external_task', message: 'Finished' }), { code: 'SOP_REVISION_CONFLICT' });
  assert.equal(mutations, 1);
  const cold = new SopStateStore(root, runtime), snapshot = await cold.status('session');
  assert.equal(snapshot.revision, 7); assert.equal(snapshot.state.status, state.status);
  assert.deepEqual(snapshot.state.slots_json, state.slots); assert.deepEqual(snapshot.state.metadata, state.metadata);
  const reply = await cold.replyDelivery('session');
  assert.equal(reply.phase, 'durable'); assert.equal(reply.turnId, 'reply-turn'); assert.deepEqual(reply.result, result);
  assert.equal(mutations, 1);
});
