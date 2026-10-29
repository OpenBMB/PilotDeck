import assert from 'node:assert/strict';
import test from 'node:test';
import {createNativeInteractionReconnectPort} from '../../src/interaction/InteractionReconnect.js';

test('W2 reconnect invalid generation preserves original pending requests and another owner', () => {
  const port = createNativeInteractionReconnectPort();
  const original = {connectionId: 'original', generation: 4};
  const foreign = {connectionId: 'foreign', generation: 8};
  const registration = port.register({ownerId: 'owner', kind: 'question', requestId: 'request',
    toolCallId: 'original-call', payload: {question: 'original question'}});
  const other = port.register({ownerId: 'other', kind: 'question', requestId: 'request',
    toolCallId: 'other-call', payload: {question: 'other question'}});
  try {
    port.reconnect('owner', original);
    port.reconnect('other', foreign);
    const before = port.snapshot('owner');
    const otherBefore = port.snapshot('other');
    assert.throws(() => port.reconnect('owner', {connectionId: 'replacement', generation: -1}, original),
      {name: 'Error', message: 'Interaction connection generation must be a non-negative safe integer.'});
    assert.deepEqual(port.currentBinding('owner'), original);
    assert.deepEqual(port.snapshot('owner'), before);
    assert.deepEqual(port.currentBinding('other'), foreign);
    assert.deepEqual(port.snapshot('other'), otherBefore);
    assert.equal(registration.active, true);
    assert.equal(other.active, true);
    const next = {connectionId: 'replacement', generation: 5};
    const replay = port.reconnect('owner', next, original);
    assert.equal(replay.outcome, 'reconnected');
    assert.deepEqual(replay.requests, [{...before[0], binding: next}]);
    assert.equal(port.isCurrent('owner', 'question', 'request', original), false);
    assert.equal(port.isCurrent('owner', 'question', 'request', next), true);
    assert.deepEqual(port.snapshot('other'), otherBefore);
  } finally {
    registration.dispose();
    other.dispose();
    port.dispose();
  }
});
