import assert from 'node:assert/strict';
import test from 'node:test';
import { createRuntimeHostCapabilityProvider } from '../../src/composition/publicHostRuntimeAdapter.ts';

test('W5 selected public host retains original context function and receiver while borrowing receiver state', async () => {
  const principal = { pilotDeckUserId: 'user', tenantId: 'tenant', actorUserId: 'actor' };
  const seen = [];
  const context = { owner: 'original', forTool(receivedPrincipal, input, signal) {
    assert.equal(this, context); assert.equal(receivedPrincipal, principal);
    seen.push({ receiver: this, input, signal }); return { owner: this.owner };
  } };
  const selection = { profile: { id: 'original', defaultSelection: { provider: 'original', model: 'original' } },
    model: { catalog: async () => ({ data: [] }) }, skills: {},
    tools: { test: async input => ({ context: input.context }) }, context };
  const old = createRuntimeHostCapabilityProvider(selection);
  const controller = new AbortController(), input = { toolId: 'tool', body: { original: true } };
  const before = structuredClone(input);
  context.forTool = () => ({ owner: 'new-function' });
  context.owner = 'borrowed-owner-state';
  selection.context = { owner: 'replacement', forTool() { return { owner: this.owner }; } };
  const next = createRuntimeHostCapabilityProvider(selection);
  assert.deepEqual(await old.call('test_tool', input, { principal, signal: controller.signal }),
    { status: 200, body: { context: { owner: 'borrowed-owner-state' } } });
  assert.deepEqual(await next.call('test_tool', input, { principal }),
    { status: 200, body: { context: { owner: 'replacement' } } });
  assert.equal(seen.length, 1); assert.equal(seen[0].input, input); assert.equal(seen[0].signal, controller.signal);
  assert.deepEqual(input, before);
  const catalog = await old.call('list_model_catalog', {}, { principal });
  catalog.body.defaultSelection.model = 'caller-change';
  assert.deepEqual((await old.call('list_model_catalog', {}, { principal })).body.defaultSelection,
    { provider: 'original', model: 'original' });
  assert.deepEqual(selection.profile.defaultSelection, { provider: 'original', model: 'original' });
  console.log('W5_PUBLIC_HOST_RECEIVER ' + JSON.stringify({ originalReceiverAndFunction: true,
    borrowedReceiverStateVisible: true, replacementContextOnlyNewProvider: true,
    callerInputUnchanged: true, returnedDefaultSelectionDetached: true }));
});
