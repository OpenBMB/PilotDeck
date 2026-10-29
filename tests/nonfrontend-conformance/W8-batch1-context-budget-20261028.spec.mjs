import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder, getSessionTokenBudget, runChatViaGateway} from '../../ui/server/pilotdeck-bridge.js';

const snapshot = {
  tokens: 0, localEstimateTokens: 0, displayTokens: 0, estimateSource: 'usage', usageTokens: 0,
  calibrationActualInputTokens: 0, calibrationEstimatedInputTokens: 0,
  totalContextTokens: 200, maxContextTokens: 150, effectiveContextTokens: 150, maxOutputTokens: 50,
  warningRatio: 0.7, blockingRatio: 0.9, state: 'ok', ratio: 0, source: 'local', exact: false,
  reservedOutputTokens: 50, estimatorError: 'original estimator unavailable',
  breakdown: {source: 'local_estimate', total: 0, system: 0, tools: 0, messages: 0, mcp: 0, memory: 0},
};
const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist() {assert.fail('budget must not persist tool result');}}});
const source = {type: 'context_budget', sessionId: 'original-session', turnId: 'original-turn', snapshot,
  timeline: {version: 1, turnId: 'original-turn', id: 'original-block', order: 1, revision: 2}};
const event = projector.project({event: source, runId: 'original-run'})[0];
const expected = Object.fromEntries(Object.entries(event).filter(([key]) => !['type', 'runId', 'timeline', 'streamBoundary'].includes(key)));

test('W8 batch1 context budget preserves original projector diagnostics without invented fields', () => {
  const before = structuredClone(source);
  const [frame] = gatewayEventToFrames(event, 'web:budget-direct', 'pilotdeck');
  assert.equal(frame.kind, 'status'); assert.equal(frame.text, 'token_budget');
  assert.equal(frame.runId, 'original-run'); assert.deepEqual(frame.timeline, source.timeline);
  assert.deepEqual(frame.tokenBudget, expected);
  assert.equal(frame.tokenBudget.exact, false);
  assert.equal(frame.tokenBudget.used, 0);
  assert.equal(frame.tokenBudget.breakdown.tools, 0);
  const sparse = gatewayEventToFrames({type: 'context_budget', used: 1, total: 2, ratio: 0.5, state: 'ok'}, 'web:sparse', 'pilotdeck')[0];
  assert.deepEqual(sparse.tokenBudget, {used: 1, total: 2, ratio: 0.5, state: 'ok'});
  assert.deepEqual(source, before);
});

test('W8 batch1 context budget ordinary stream and AlwaysOn cache retain the same original facts', async () => {
  const frames = [], delivered = [];
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => delivered.push(frame));
  forward('always-on:turn-event', {sessionKey: 'web:budget-always-on', channelKey: 'web', event});
  assert.deepEqual(getSessionTokenBudget('web:budget-always-on'), expected);
  assert.deepEqual(delivered.find(f => f.text === 'token_budget').tokenBudget, expected);
  await runChatViaGateway('original budget test', {sessionId: 'web:budget-normal', projectPath: process.env.TMPDIR,
    runId: 'original-run'}, {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => ({
    async *submitTurn() {yield event; yield {type: 'turn_completed', finishReason: 'completed', resultType: 'success', usage: {}};},
  })});
  assert.deepEqual(frames.find(f => f.text === 'token_budget').tokenBudget, expected);
  assert.deepEqual(getSessionTokenBudget('web:budget-normal'), expected);
  assert.deepEqual(getSessionTokenBudget('web:missing-budget'), {used: 0, total: 0, unknown: true});
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'context-budget.json'), JSON.stringify({source,event,expected,frames,delivered,
    normalCache: getSessionTokenBudget('web:budget-normal'), alwaysOnCache: getSessionTokenBudget('web:budget-always-on'),
    limits: 'Actual original Agent projector/Web mapper/chat stream and AlwaysOn function;controlled stream and sinks,not tokenizer/provider/browser.',
  }, null, 2));
});
