import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {GatewayTurnReplayStore} from '../../src/gateway/client/GatewayTurnReplayStore.ts';
import {reconnectBridgeInteraction, gatewayEventToFrames} from '../../ui/server/pilotdeck-bridge.js';

test('W8 batch1 truncated original replay refuses unanchored deltas and exposes incomplete view', async () => {
  const store = new GatewayTurnReplayStore({eventLimit: 2});
  const state = {sessionKey: 'web:gap', runId: 'original-run', active: true};
  const frames = [];
  const gateway = {reconnectInteraction: async () => ({outcome: 'reconnected', requests: []}),
    getActiveTurnSnapshot: async input => store.snapshot(input)};
  const previousBinding = {connectionId: 'retired', generation: 1};
  const reconnect = () => reconnectBridgeInteraction({gateway, state, previousBinding,
    writer: {send: frame => frames.push(frame)}, schedulePolling: false});
  try {
    store.start(state.sessionKey, 'original-run');
    for (const text of ['missing-prefix', 'middle', 'tail']) store.record(state.sessionKey,
      {type: 'assistant_text_delta', runId: 'original-run', text});
    const before = store.snapshot({sessionKey: state.sessionKey});
    assert.equal(before.truncated, true);
    await reconnect();
    assert.equal(frames.filter(frame => frame.kind === 'stream_delta').length, 0,
      'unanchored suffix must not look like a complete stream');
    assert.equal(frames.length, 1); const gap = frames[0];
    assert.equal(gap.kind, 'error'); assert.equal(gap.terminal, false);
    assert.equal(gap.code, 'gateway_replay_incomplete'); assert.equal(gap.replayIncomplete, true);
    assert.equal(gap.runId, 'original-run'); assert.match(gap.content, /incomplete/i);
    assert.equal(state.active, true); assert.equal(state.runId, 'original-run');
    assert.equal(state.activeTurnReplayIncomplete, true);
    assert.deepEqual(store.snapshot({sessionKey: state.sessionKey}), before);
    await reconnect(); assert.equal(frames.length, 1, 'same gap should not flood the view');
    store.start(state.sessionKey, 'next-run');
    store.record(state.sessionKey, {type: 'assistant_text_delta', runId: 'next-run', text: 'complete-prefix'});
    await reconnect();
    assert.equal(frames.at(-1).content, 'complete-prefix'); assert.equal(frames.at(-1).runId, 'next-run');
    assert.equal(state.activeTurnReplayIncomplete, false);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'replay-gap.json'), JSON.stringify({before, frames,
      noAuthorityMutation: true, noResubmit: true,
      limit: 'Original in-memory replay store and exported bridge reconnect; no durable session recovery, full WS reconnect or new business cursor'}, null, 2));
  } finally {store.dispose();}
});

test('W8 batch1 session activity cannot bypass incomplete replay refusal', async () => {
  const text = fs.readFileSync(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('bridge.js', text, ts.ScriptTarget.Latest, true);
  const names = ['getSessionActivityViaGateway', 'createIncompleteReplayFrame'];
  const declarations = ast.statements.filter(node => names.includes(node.name?.text)).map(node => node.getText(ast).replace(/^export /, ''));
  const snapshot = {active: true, runId: 'owner-run', sessionKey: 'web:status', truncated: true,
    events: [{type: 'assistant_text_delta', text: 'missing-prefix suffix', runId: 'owner-run'}]};
  const context = vm.createContext({sessionState: new Map(),
    isPilotDeckSessionKey: () => true, ensureGateway: async () => ({getActiveTurnSnapshot: async () => snapshot}),
    reconnectActiveInteractionsAfterGatewayReconnect: async () => {}, gatewayEventToFrames,
    createNormalizedMessage: fields => fields, logUiServerCatch() {}, console,
    getFallbackSessionActivity: () => assert.fail('valid original snapshot should not become unknown')});
  vm.runInContext(declarations.join('\n') + '\nglobalThis.read = getSessionActivityViaGateway;', context);
  const result = await context.read('web:status');
  assert.equal(result.isProcessing, true); assert.equal(result.activeRunId, 'owner-run');
  assert.equal(result.activeTurnMessages.length, 1);
  assert.equal(result.activeTurnMessages[0].code, 'gateway_replay_incomplete');
  assert.equal(result.activeTurnMessages[0].terminal, false);
  assert.equal(result.activeTurnMessages.some(frame => frame.kind === 'stream_delta'), false);
  snapshot.truncated = false;
  const complete = await context.read('web:status');
  assert.equal(complete.activeTurnMessages[0].content, 'missing-prefix suffix');
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'replay-status.json'), JSON.stringify({result, complete,
    originalFunctionBody: true, controlledGatewaySnapshot: true, authorityUnchanged: true}, null, 2));
});
