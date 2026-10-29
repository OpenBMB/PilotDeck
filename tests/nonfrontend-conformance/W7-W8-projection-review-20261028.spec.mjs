import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {gatewayEventToFrames} from '../../ui/server/pilotdeck-bridge.js';

const source = readFileSync(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url), 'utf8');
const ast = ts.createSourceFile('bridge.js', source, ts.ScriptTarget.Latest, true);
function harness(state, snapshot) {
  const names = new Set(['createIncompleteReplayFrame', 'applyActiveTurnSnapshotReplay', 'emitReplayFrames', 'getSessionActivityViaGateway']);
  const bodies = ast.statements.filter(node => names.has(node.name?.text)).map(node => node.getText(ast).replace(/^export /, ''));
  const context = vm.createContext({console, Set, Number, sessionState: new Map([[state.sessionKey, state]]),
    createNormalizedMessage: fields => fields, gatewayEventToFrames,
    setLocalActiveRun: (target, runId) => {target.runId = runId; target.active = true;},
    isPilotDeckSessionKey: () => true, ensureGateway: async () => ({getActiveTurnSnapshot: async () => snapshot}),
    reconnectActiveInteractionsAfterGatewayReconnect: async () => {}, beginActivitySnapshotRead: () => ({}),
    syncLocalActiveRunFromSnapshot: () => ({applied: true}), logUiServerCatch() {},
    getFallbackSessionActivity: () => assert.fail('unexpected fallback')});
  vm.runInContext(bodies.join('\n') + '\nglobalThis.apply = applyActiveTurnSnapshotReplay; globalThis.read = getSessionActivityViaGateway;', context);
  return context;
}

test('W7 projection shortened same-run snapshot stays incomplete until a new run', () => {
  const state = {sessionKey: 'review', active: true, runId: 'run', activeTurnReplayRunId: 'run', activeTurnReplayEventCount: 3};
  const snapshot = {active: true, runId: 'run', events: [{type: 'assistant_text_delta', runId: 'run', text: 'suffix'}]};
  const original = structuredClone(snapshot);
  const context = harness(state, snapshot);
  const frames = [];
  const writer = {send: frame => frames.push(frame)};
  assert.equal(context.apply(state, snapshot, writer, 'pilotdeck', new Set()), false);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].terminal, false);
  assert.equal(frames[0].replayIncomplete, true);
  assert.equal(state.active, true);
  assert.equal(state.runId, 'run');
  assert.equal(context.apply(state, snapshot, writer, 'pilotdeck', new Set()), false);
  assert.equal(frames.length, 1);
  assert.deepEqual(snapshot, original);
  for (const field of ['producerId', 'producerSequence', 'eventId', 'cursor']) assert.equal(field in frames[0], false);
  const next = {active: true, runId: 'next', events: [{type: 'assistant_text_delta', runId: 'next', text: 'new prefix'}]};
  assert.equal(context.apply(state, next, writer, 'pilotdeck', new Set()), true);
  assert.equal(frames.at(-1).content, 'new prefix');
  assert.equal(state.activeTurnReplayIncomplete, false);
});

test('W7 projection status obeys existing same-run gap without inventing termination', async () => {
  const state = {sessionKey: 'review', active: true, runId: 'run', inputQueue: [], activeTurnReplayIncomplete: true, activeTurnReplayGapRunId: 'run'};
  const snapshot = {active: true, runId: 'run', truncated: false, events: [{type: 'assistant_text_delta', runId: 'run', text: 'suffix'}]};
  const context = harness(state, snapshot);
  const result = await context.read(state.sessionKey);
  assert.equal(result.isProcessing, true);
  assert.equal(result.activeRunId, 'run');
  assert.equal(result.activeTurnMessages.length, 1);
  assert.equal(result.activeTurnMessages[0].code, 'gateway_replay_incomplete');
  assert.equal(result.activeTurnMessages[0].terminal, false);
  assert.equal(result.activeTurnMessages[0].kind, 'text');
  const hidden = await context.read(state.sessionKey, 'pilotdeck', false);
  assert.equal(hidden.activeTurnMessages.length, 0);
  snapshot.runId = 'next'; snapshot.events[0].runId = 'next';
  const next = await context.read(state.sessionKey);
  assert.equal(next.activeRunId, 'next');
  assert.equal(next.activeTurnMessages[0].content, 'suffix');
  assert.equal(next.activeTurnMessages[0].replayIncomplete, undefined);
});

test('W7 projection media preserves supplied facts and copies metadata without adding authority', () => {
  const attachment = {type: 'file', source: 'tool_result', path: 'C:\\owner\\report.pdf', metadata: {toolCallId: 'tool', eventId: 'supplied-event'}};
  const event = {type: 'assistant_attachment', runId: 'run', attachment};
  const before = structuredClone(event);
  const [frame] = gatewayEventToFrames(event, 'session', 'pilotdeck');
  assert.deepEqual(frame.attachment, attachment);
  assert.notEqual(frame.attachment, attachment);
  assert.notEqual(frame.attachment.metadata, attachment.metadata);
  assert.equal(frame.attachmentStatus, 'reference-only');
  assert.ok(frame.content.includes(attachment.path));
  assert.equal(frame.attachment.metadata.eventId, 'supplied-event');
  for (const field of ['producerId', 'producerSequence', 'cursor']) assert.equal(field in frame, false);
  frame.attachment.metadata.toolCallId = 'consumer-copy';
  assert.deepEqual(event, before);
});
