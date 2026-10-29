import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder, runChatViaGateway} from '../../ui/server/pilotdeck-bridge.js';

const identity = {sessionId: 'original-session', turnId: 'original-turn',
  timeline: {version: 1, turnId: 'original-turn', id: 'original-block', order: 1, revision: 1}};
const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist() {assert.fail('selected kinds cannot create tool artifacts');}}});
const project = event => projector.project({event: {...identity, ...event}, runId: 'original-run'});
const result = {type: 'success', sessionId: identity.sessionId, turnId: identity.turnId, stopReason: 'completed',
  usage: {inputTokens: 0, outputTokens: 0}, permissionDenials: [], turns: 1,
  startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:01.000Z', structuredOutput: {ok: false, count: 0, items: []}};
const cases = [
  {source: {type: 'turn_started'}, type: 'turn_started', check(frames) {assert.equal(frames[0].kind, 'status'); assert.equal(frames[0].text, 'started');}},
  {source: {type: 'input_accepted', messages: []}, type: 'input_accepted', check(frames) {assert.deepEqual(frames, []);}},
  {source: {type: 'steer_applied', itemId: 'original-item', message: {role: 'user', content: [{type: 'text', text: 'Original guidance', timeline: identity.timeline}]}}, type: 'steer_applied', check(frames) {assert.equal(frames[0].role, 'user'); assert.equal(frames[0].content, 'Original guidance'); assert.equal(frames[0].queueItemId, 'original-item'); assert.equal(frames[0].isSteer, true);}},
  {source: {type: 'model_request_started', provider: 'original-provider', model: 'original-model'}, type: 'model_request_started', check(frames) {assert.equal(frames[0].kind, 'status'); assert.equal(frames[0].text, 'model_request_started'); assert.equal(frames[0].model, 'original-model'); assert.equal(frames[0].provider, 'original-provider');}},
  {source: {type: 'file_artifacts', artifacts: [{id: 'original-artifact', name: 'result.txt', path: 'output/result.txt', operation: 'updated', source: 'workspace_diff', status: 'incomplete', size: 0, createdAt: '2026-10-28T00:00:00.000Z', attribution: {completeness: 'incomplete', reason: 'concurrent_workspace_owners', evidence: 'workspace_diff'}}]}, type: 'file_artifacts', check(frames, event) {assert.equal(frames[0].kind, 'file_artifacts'); assert.deepEqual(frames[0].artifacts, event.artifacts);}},
  {source: {type: 'tool_results_projected', message: {role: 'tool', content: [{type: 'tool_result_reference', toolCallId: 'original-tool', path: '/original/read-only/result.txt'}]}}, type: 'tool_result_detail_available', check(frames) {assert.equal(frames[0].kind, 'tool_result'); assert.equal(frames[0].toolId, 'original-tool'); assert.equal(frames[0].resultPath, '/original/read-only/result.txt');}},
  {source: {type: 'turn_completed', result}, type: 'structured_output', check(frames) {assert.equal(frames[0].kind, 'status'); assert.equal(frames[0].text, 'structured'); assert.deepEqual(frames[0].payload, result.structuredOutput);}},
  {source: {type: 'mode_change_requested', mode: 'plan'}, type: 'plan_mode_changed', check(frames) {assert.equal(frames[0].kind, 'status'); assert.equal(frames[0].text, 'mode:plan');}},
  {source: {type: 'turn_failed', error: {code: 'agent_invalid_state', message: 'Original failure', userHint: 'Original hint'}}, type: 'error', check(frames) {assert.equal(frames[0].kind, 'error'); assert.equal(frames[0].code, 'agent_invalid_state'); assert.equal(frames[0].content, 'Original failure'); assert.equal(frames[0].userHint, 'Original hint'); assert.equal(frames[0].recoverable, false);}},
];

test('W8 batch1 source kinds original projector and mapper preserve nine selected protocol forms', () => {
  const evidence = [];
  for (const row of cases) {
    const before = structuredClone(row.source), event = project(row.source).find(event => event.type === row.type);
    assert.ok(event, row.type);
    const frames = gatewayEventToFrames(event, 'web:source-kinds', 'pilotdeck');
    row.check(frames, event);
    for (const frame of frames) {assert.equal(frame.runId, 'original-run'); assert.deepEqual(frame.timeline, identity.timeline);}
    assert.deepEqual(row.source, before);
    evidence.push({source: row.source, event, frames});
  }
  const accepted = project(cases[1].source)[0];
  const selection = {provider: 'original-provider', model: 'original-model', reasoning: 0};
  const enriched = gatewayEventToFrames({...accepted, modelSelection: selection}, 'web:source-kinds', 'pilotdeck');
  assert.equal(enriched[0].type, 'model-selection-saved'); assert.deepEqual(enriched[0].selection, selection);
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'source-kinds.json'), JSON.stringify({evidence, enriched,
    limits: 'Nine selected original projector outputs;modelSelection is controlled coordinator enrichment;artifact collection/detail fetch/provider/browser not executed;inline fullText and providerError not accepted.'}, null, 2));
});

test('W8 batch1 source kinds live paths preserve structured result and one final completion', async () => {
  const events = cases.filter(row => row.type !== 'error' && row.type !== 'structured_output')
    .flatMap(row => project(row.source));
  events.push(...project({type: 'turn_completed', result}));
  const frames = [], notifications = [];
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => notifications.push(frame));
  for (const event of events) forward('always-on:turn-event', {sessionKey: 'web:source-always-on', channelKey: 'web', event});
  const outcome = await runChatViaGateway('Original input', {sessionId: 'web:source-stream', runId: 'original-run', projectPath: process.env.TMPDIR},
    {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => ({async *submitTurn() {yield* events;}})});
  assert.equal(outcome.sawTurnCompleted, true);
  for (const sink of [frames, notifications]) {
    assert.equal(sink.filter(frame => frame.kind === 'complete').length, 1);
    assert.deepEqual(sink.find(frame => frame.text === 'structured').payload, result.structuredOutput);
    assert.equal(sink.some(frame => frame.kind === 'file_artifacts'), true);
    assert.equal(sink.some(frame => frame.resultPath === '/original/read-only/result.txt'), true);
    assert.equal(sink.some(frame => frame.kind === 'error'), false);
  }
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'source-kinds-live.json'), JSON.stringify({events,frames,notifications,outcome,
    limits: 'Actual server live functions with controlled stream/sinks;no original input queue/artifact collector/model/file read/browser execution.'}, null, 2));
});

test('W8 batch1 source kinds original inline tool detail retains real result instead of placeholder', () => {
  const observations = [];
  for (const fullText of ['Original inline tool result', '', 'prefix-' + 'x'.repeat(24000) + '-suffix']) {
    const source = {type: 'tool_results_projected', message: {role: 'tool', content: [
      {type: 'tool_result', toolCallId: 'original-inline-tool', content: [{type: 'text', text: fullText}]}]}};
    const before = structuredClone(source), event = project(source)[0];
    assert.equal(event.type, 'tool_result_detail_available');
    assert.equal(event.fullText, fullText);
    const frame = gatewayEventToFrames(event, 'web:inline-result', 'pilotdeck')[0];
    assert.equal(frame.toolId, 'original-inline-tool');
    assert.equal(frame.kind, 'tool_result');
    assert.equal(Object.hasOwn(frame, 'resultPath'), false);
    if (fullText.length <= 20000) assert.equal(frame.content, fullText);
    else {
      assert.equal(frame.content.startsWith('prefix-'), true);
      assert.equal(frame.content.endsWith('-suffix'), true);
      assert.match(frame.content, /UI preview truncated/);
      assert.ok(frame.content.length < fullText.length);
    }
    assert.deepEqual(source, before);
    observations.push({event, frame});
  }
  const legacy = gatewayEventToFrames({type: 'tool_result_detail_available', toolCallId: 'original-tool'}, 'web:inline-result', 'pilotdeck')[0];
  assert.equal(legacy.content, 'Full tool result is available.');
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'inline-tool-result.json'), JSON.stringify({observations, legacy,
    limits: 'Original canonical tool_result block through actual projector/mapper;no tool execution,file read,browser or complete tool-error semantics.'}, null, 2));
});
