import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder, runChatViaGateway, reconnectBridgeInteraction} from '../../ui/server/pilotdeck-bridge.js';

const source = {type: 'prompt_suggestion', sessionId: 'original-session', turnId: 'original-turn',
  suggestion: 'Inspect the original result', timeline: {version: 1, turnId: 'original-turn', id: 'original-block', order: 1, revision: 1}};
const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist() {assert.fail('suggestion cannot persist tool result');}}});
const event = projector.project({event: source, runId: 'original-run'})[0];

test('W8 batch1 prompt suggestion original projection stays outside transcript and processing status', () => {
  const before = structuredClone(source);
  const frames = gatewayEventToFrames(event, 'web:suggestion', 'pilotdeck');
  assert.equal(frames.length, 1, 'original suggestion must reach a dedicated consumer event');
  assert.deepEqual(frames[0], {sessionId: 'web:suggestion', provider: 'pilotdeck', runId: 'original-run',
    timeline: source.timeline, streamState: undefined, type: 'prompt-suggestion', suggestion: source.suggestion});
  for (const field of ['kind', 'content', 'role', 'canInterrupt', 'success']) assert.equal(Object.hasOwn(frames[0], field), false);
  assert.deepEqual(source, before);
});

test('W8 batch1 prompt suggestion original live paths deliver guidance without reopening completed turns', async () => {
  const frames = [], notifications = [];
  const completed = {type: 'turn_completed', runId: 'original-run', finishReason: 'completed', resultType: 'success', usage: {}};
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => notifications.push(frame));
  for (const e of [event, completed]) forward('always-on:turn-event', {sessionKey: 'web:suggestion-always-on', channelKey: 'web', event: e});
  assert.equal(notifications.filter(f => f.type === 'prompt-suggestion').length, 1);
  const result = await runChatViaGateway('Original input', {sessionId: 'web:suggestion-stream', runId: 'original-run', projectPath: process.env.TMPDIR},
    {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => ({async *submitTurn() {yield event; yield completed;}})});
  assert.equal(result.sawTurnCompleted, true);
  const suggestion = frames.find(f => f.type === 'prompt-suggestion');
  assert.equal(suggestion.suggestion, source.suggestion);
  assert.equal(suggestion.kind, undefined);
  assert.equal(frames.filter(f => f.kind === 'complete').length, 1);
  assert.equal(frames.some(f => f.kind === 'text' && f.content === source.suggestion), false);
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'prompt-suggestion.json'), JSON.stringify({source,event,frames,notifications,result,
    limits: 'Original Agent projector,Web mapper,runChat and AlwaysOn functions;controlled stream/sinks,no suggestion generator/provider/browser opt-in.',
  }, null, 2));
});

test('W8 batch1 prompt suggestion historical snapshot does not replay stale guidance', async () => {
  const frames = [];
  await reconnectBridgeInteraction({gateway: {
    reconnectInteraction: async () => ({outcome: 'reconnected', requests: []}),
    getActiveTurnSnapshot: async () => ({active: false, terminal: true, runId: 'original-run', events: [event]}),
  }, state: {sessionKey: 'web:suggestion-replay'}, previousBinding: {connectionId: 'original-binding', generation: 1},
    writer: {send: frame => frames.push(frame)}, schedulePolling: false});
  assert.equal(frames.some(f => f.type === 'prompt-suggestion'), false);
});

test('W8 batch1 prompt suggestion session activity cannot bypass live-only snapshot suppression', async () => {
  const text = fs.readFileSync(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('bridge.js', text, ts.ScriptTarget.Latest, true);
  const declaration = ast.statements.find(node => node.name?.text === 'getSessionActivityViaGateway');
  const snapshot = {active: true, runId: 'original-run', events: [event,
    {type: 'assistant_text_delta', runId: 'original-run', text: 'Original transcript'}]};
  const context = vm.createContext({sessionState: new Map(), console,
    isPilotDeckSessionKey: () => true, ensureGateway: async () => ({getActiveTurnSnapshot: async () => snapshot}),
    reconnectActiveInteractionsAfterGatewayReconnect: async () => {}, gatewayEventToFrames,
    getFallbackSessionActivity: () => assert.fail('valid snapshot must remain authoritative')});
  vm.runInContext(declaration.getText(ast).replace(/^export /, '') + '\nglobalThis.read = getSessionActivityViaGateway;', context);
  const result = await context.read('web:suggestion-status');
  assert.equal(result.isProcessing, true);
  assert.equal(result.activeRunId, 'original-run');
  assert.equal(result.activeTurnMessages.some(frame => frame.type === 'prompt-suggestion'), false);
  assert.equal(result.activeTurnMessages.length, 1);
  assert.equal(result.activeTurnMessages[0].content, 'Original transcript');
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'prompt-suggestion-status.json'), JSON.stringify({snapshot, result,
    originalFunctionBody: true, controlledGatewaySnapshot: true, noBrowser: true}, null, 2));
});
