import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder, runChatViaGateway} from '../../ui/server/pilotdeck-bridge.js';

const source = {type: 'turn_failed', sessionId: 'original-session', turnId: 'original-turn',
  error: {code: 'agent_model_error', message: 'Original model failure', userHint: 'Original recovery hint',
    details: {provider: 'original-provider', protocol: 'original-protocol', status: 0, code: 'original-provider-code', message: 'Original provider diagnostic', raw: {count: 0, retry: false}}},
  timeline: {version: 1, turnId: 'original-turn', id: 'original-error', order: 1, revision: 1}};
const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist() {assert.fail('error cannot persist tool result');}}});
const event = projector.project({event: source, runId: 'original-run'})[0];

test('W8 batch1 original error diagnostics preserve projector-defined provider fields', () => {
  const before = structuredClone(event);
  const frame = gatewayEventToFrames(event, 'web:error', 'pilotdeck')[0];
  assert.equal(frame.kind, 'error'); assert.equal(frame.terminal, true);
  assert.equal(frame.code, source.error.code); assert.equal(frame.content, source.error.message);
  assert.equal(frame.userHint, source.error.userHint); assert.equal(frame.recoverable, false);
  assert.deepEqual(frame.providerError, event.providerError);
  assert.equal(frame.providerError.status, 0);
  assert.equal(frame.providerError.raw, JSON.stringify(source.error.details.raw));
  frame.providerError.message = 'consumer mutation'; assert.deepEqual(event, before);
  const sparse = gatewayEventToFrames({type: 'error', message: 'Legacy failure', recoverable: false}, 'web:error', 'pilotdeck')[0];
  assert.equal(Object.hasOwn(sparse, 'providerError'), false);
});

test('W8 batch1 original error diagnostics live paths retain failure and original completion', async () => {
  const frames = [], notifications = [];
  const completed = {type: 'turn_completed', runId: 'original-run', finishReason: 'model_error', resultType: 'error', usage: {}};
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => notifications.push(frame));
  for (const e of [event, completed]) forward('always-on:turn-event', {sessionKey: 'web:error-always-on', channelKey: 'web', event: e});
  const outcome = await runChatViaGateway('Original input', {sessionId: 'web:error-stream', runId: 'original-run', projectPath: process.env.TMPDIR},
    {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => ({async *submitTurn() {yield event; yield completed;}})});
  assert.equal(outcome.sawTurnCompleted, true);
  for (const sink of [frames, notifications]) {
    assert.deepEqual(sink.find(frame => frame.kind === 'error').providerError, event.providerError);
    assert.equal(sink.filter(frame => frame.kind === 'complete').length, 1);
    assert.equal(sink.find(frame => frame.kind === 'complete').success, false);
  }
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'error-diagnostics.json'), JSON.stringify({source,event,frames,notifications,outcome,
    limits: 'Original Agent projector and actual Web mapper/runChat/AlwaysOn;controlled stream/sinks,no provider request or browser.'}, null, 2));
});
