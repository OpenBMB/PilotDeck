import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveQueuedInputRecovery } from '../../src/session/resume/resumeAgentSession.js';

const entry = (itemId, turnId) => ({ type: 'agent_turn_enqueued', itemId, turnId,
  input: { type: 'text', text: itemId }, submitOptions: {} });
const storage = {};
const unresolved = [{ kind: 'queued_input', id: 'item-1', state: 'incomplete' }];
const owner = (itemId, turnId) => new Map([[itemId, turnId]]);

test('W1 queued recovery default guard refuses without authorization', async () => {
  const result = await resolveQueuedInputRecovery({ canContinue: false, unresolved, turnInbox: owner('item-1', 'turn-1') }, [entry('item-1', 'turn-1')], () => undefined, storage);
  assert.equal(result, undefined);
});

test('W1 queued recovery accepts one exact authorized FIFO identity', async () => {
  const result = await resolveQueuedInputRecovery({ canContinue: false, unresolved, turnInbox: owner('item-1', 'turn-1') }, [entry('item-1', 'turn-1')], () => ({ itemId: 'item-1', turnId: 'turn-1' }), storage);
  assert.deepEqual(result, { itemId: 'item-1', turnId: 'turn-1' });
});

test('W1 queued recovery rejects mismatched, multi-item, and execution-unknown states', async () => {
  const mismatch = await resolveQueuedInputRecovery({ canContinue: false, unresolved, turnInbox: owner('item-1', 'turn-1') }, [entry('item-1', 'turn-1')], () => ({ itemId: 'other', turnId: 'turn-1' }), storage);
  const multi = await resolveQueuedInputRecovery({ canContinue: false, unresolved: [...unresolved, { kind: 'queued_input', id: 'item-2', state: 'incomplete' }], turnInbox: new Map([['item-1', 'turn-1'], ['item-2', 'turn-2']]) }, [entry('item-1', 'turn-1'), entry('item-2', 'turn-2')], () => ({ itemId: 'item-1', turnId: 'turn-1' }), storage);
  const unknown = await resolveQueuedInputRecovery({ canContinue: false, unresolved: [{ kind: 'operation', id: 'op', state: 'result_unknown' }], turnInbox: owner('item-1', 'turn-1') }, [entry('item-1', 'turn-1')], () => ({ itemId: 'item-1', turnId: 'turn-1' }), storage);
  assert.deepEqual({ mismatch, multi, unknown }, { mismatch: undefined, multi: undefined, unknown: undefined });
});

test('W1 queued recovery rejects a historical discarded identity while a different item is pending', async () => {
  const entries = [
    entry('old', 'old-turn'),
    { type: 'agent_turn_discarded', itemId: 'old', turnId: 'old-turn' },
    entry('pending', 'pending-turn'),
  ];
  const result = await resolveQueuedInputRecovery({ canContinue: false,
    unresolved: [{ kind: 'queued_input', id: 'pending', state: 'incomplete' }], turnInbox: owner('pending', 'pending-turn') }, entries,
  () => ({ itemId: 'old', turnId: 'old-turn' }), storage);
  assert.equal(result, undefined);
});

test('W1 queued recovery is inert for a continuable session', async () => {
  let called = false;
  const result = await resolveQueuedInputRecovery({ canContinue: true, unresolved: [] }, [entry('item-1', 'turn-1')], () => { called = true; return { itemId: 'item-1', turnId: 'turn-1' }; }, storage);
  assert.equal(result, undefined);
  assert.equal(called, false);
});
