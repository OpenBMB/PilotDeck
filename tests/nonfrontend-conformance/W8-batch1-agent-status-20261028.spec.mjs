import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {TurnFinalizer} from '../../src/agent/loop/TurnFinalizer.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder, runChatViaGateway} from '../../ui/server/pilotdeck-bridge.js';

const identity = {sessionId: 'original-session', turnId: 'original-turn',
  timeline: {version: 1, turnId: 'original-turn', id: 'original-status', order: 1, revision: 1}};
const originals = [
  {type: 'warning', code: 'original-warning', message: 'Original warning', metadata: {count: 0, retry: false}},
  {type: 'token_cap_adjusted', provider: 'original-provider', model: 'original-model', cap: 'output', previous: 0, next: 4096, reason: 'provider_limit'},
  {type: 'empty_output_recovery', provider: 'original-provider', model: 'original-model', finishReason: 'length', previousMaxOutputTokens: 0, nextMaxOutputTokens: 4096},
  {type: 'turn_continued', reason: 'model_error'},
  {type: 'model_recovery_failed', provider: 'original-provider', model: 'original-model',
    error: {provider: 'original-provider', protocol: 'original-protocol', code: 'original-recovery-code',
      message: 'Original recovery failure', status: 0, retryable: false, raw: {count: 0, retry: false}}},
].map(event => ({...identity, ...event}));
const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist() {assert.fail('status cannot persist tool result');}}});
const events = originals.map(event => projector.project({event, runId: 'original-run'})[0]);

for (const [index, source] of originals.entries()) {
  test(`W8 batch1 original status ${source.type} preserves nonterminal diagnostic detail`, () => {
    const event = events[index], before = structuredClone(event);
    const frames = gatewayEventToFrames(event, 'web:status', 'pilotdeck');
    assert.equal(frames.length, 1, 'original diagnostic must not disappear');
    const frame = frames[0];
    assert.equal(frame.kind, 'status');
    assert.equal(frame.text, event.detail.message ?? event.event);
    assert.deepEqual(frame.agentStatus, {event: event.event, detail: event.detail});
    assert.equal(frame.runId, 'original-run');
    assert.deepEqual(frame.timeline, identity.timeline);
    for (const field of ['terminal', 'success', 'exitCode', 'toolId', 'role']) assert.equal(Object.hasOwn(frame, field), false);
    frame.agentStatus.detail.w8ConsumerMutation = true;
    assert.deepEqual(event, before, 'consumer cannot mutate original diagnostic');
  });
}

test('W8 batch1 original status live paths retain diagnostics and original completion', async () => {
  const frames = [], notifications = [];
  const completed = {type: 'turn_completed', runId: 'original-run', finishReason: 'completed', resultType: 'success', usage: {}};
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => notifications.push(frame));
  for (const event of [...events, completed]) forward('always-on:turn-event', {sessionKey: 'web:status-always-on', channelKey: 'web', event});
  const result = await runChatViaGateway('Original input', {sessionId: 'web:status-stream', runId: 'original-run', projectPath: process.env.TMPDIR},
    {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => ({async *submitTurn() {yield* events; yield completed;}})});
  assert.equal(result.sawTurnCompleted, true);
  for (const sink of [frames, notifications]) {
    assert.deepEqual(sink.filter(frame => frame.agentStatus).map(frame => frame.agentStatus), events.map(event => ({event: event.event, detail: event.detail})));
    assert.equal(sink.filter(frame => frame.kind === 'complete').length, 1);
    assert.equal(sink.some(frame => frame.kind === 'error'), false);
    assert.equal(sink.some(frame => frame.role === 'assistant' && frame.kind === 'text'), false);
  }
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'agent-status.json'), JSON.stringify({originals,events,frames,notifications,result,
    limits: 'Original Agent projector and Web mapper/runChat/AlwaysOn;controlled input iterable/output sinks,no provider recovery/browser execution.'}, null, 2));
});

test('W8 batch1 original status finalizer explicit kind and text survive without named whitelist', async () => {
  const recorded = [], observations = [];
  const finalizer = new TurnFinalizer({turn: {sessionId: 'original-session', turnId: 'original-turn'},
    host: {status: {onAgentStatusMessage: status => recorded.push(status)}}}, undefined, () => new Date(0));
  const statuses = [
    {event: 'original-custom-info', kind: 'status', text: 'Original informational state', detail: {count: 0, ready: false}},
    {event: 'max_budget_reached', kind: 'error', text: 'Budget exhausted.', detail: {code: 'original-budget-code',
      messageI18n: {key: 'original.failure'}, userHint: 'Original hint', userHintI18n: {key: 'original.hint'}}},
  ];
  for (const status of statuses) {
    const source = await finalizer.status(status), event = projector.project({event: source, runId: 'original-run'})[0];
    const frames = gatewayEventToFrames(event, 'web:explicit-status', 'pilotdeck');
    assert.equal(frames.length, 1);
    assert.equal(frames[0].kind, status.kind);
    assert.equal(frames[0].code, status.event);
    assert.equal(frames[0].content, status.text);
    assert.deepEqual(frames[0].agentStatus, {event: status.event, kind: status.kind, text: status.text, detail: status.detail});
    if (status.kind === 'error') {assert.equal(frames[0].terminal, true); assert.equal(frames[0].userHint, status.detail.userHint);}
    else assert.equal(Object.hasOwn(frames[0], 'terminal'), false);
    observations.push({source,event,frames});
  }
  assert.deepEqual(recorded, statuses);
  const frames = [], failure = observations[1].event;
  await runChatViaGateway('Original failed input', {sessionId: 'web:explicit-status-stream', runId: 'original-run', projectPath: process.env.TMPDIR},
    {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => ({async *submitTurn() {
      yield failure;
      yield {type: 'error', runId: 'original-run', code: 'agent_model_error', message: 'Duplicate original failure', recoverable: false};
      yield {type: 'turn_completed', runId: 'original-run', finishReason: 'model_error', resultType: 'error', usage: {}};
    }})});
  assert.equal(frames.filter(frame => frame.kind === 'error').length, 1, 'explicit error status prevents duplicate error projection');
  assert.equal(frames.find(frame => frame.kind === 'error').content, statuses[1].text);
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'explicit-agent-status.json'), JSON.stringify({recorded,observations,frames,
    limits: 'Original TurnFinalizer.status host callback and projector/Web functions;controlled stream,not original budget decision/provider/browser.'}, null, 2));
});
