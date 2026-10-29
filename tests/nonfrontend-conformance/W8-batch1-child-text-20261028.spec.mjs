import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {InProcessGateway} from '../../src/gateway/client/InProcessGateway.ts';
import {SessionRouter} from '../../src/gateway/SessionRouter.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../src/gateway/client/RemoteGateway.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder, runChatViaGateway} from '../../ui/server/pilotdeck-bridge.js';

test('W8 batch1 optional child text follows existing child detail projection without parent transcript contamination', async () => {
  const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist: () => undefined}});
  const source = {type: 'subagent_model_event', subagentId: 'original-child',
    subagentType: 'research', event: {type: 'text_delta', text: 'Original child output'}};
  const before = structuredClone(source);
  const observations = [];
  try {
    for (const forwardSubagentText of [false, true]) {
      const [event] = projector.project({event: source, runId: 'parent-run', forwardSubagentText});
      assert.equal(event.type, forwardSubagentText ? 'subagent_text_delta' : 'agent_status');
      const frames = gatewayEventToFrames(event, 'web:parent', 'pilotdeck');
      assert.equal(frames.length, 1, 'both original Gateway forms must reach the existing child view');
      const frame = frames[0];
      assert.equal(frame.kind, 'stream_delta');
      assert.equal(frame.isSubagentDetail, true);
      assert.equal(frame.subagentId, 'original-child');
      assert.equal(frame.sessionId, 'web:parent');
      assert.equal(frame.runId, 'parent-run');
      assert.equal(frame.content, 'Original child output');
      const delivered = [];
      const forward = createAlwaysOnTurnEventForwarder((session, frame) => delivered.push({session, frame}));
      forward('always-on:turn-event', {sessionKey: 'web:parent', channelKey: 'web', event});
      const forwarded = delivered.filter(v => v.frame.kind === 'stream_delta');
      assert.equal(forwarded.length, 1);
      assert.equal(forwarded[0].frame.isSubagentDetail, true);
      assert.equal(forwarded[0].frame.subagentId, 'original-child');
      assert.deepEqual(source, before);
      observations.push({event, frame, delivered});
    }
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'child-text.json'), JSON.stringify({
      observations, originalProjector: true, sourceImmutable: true, realChannels: false,
      limit: 'Existing child-detail frame contract; no browser screenshot or child runtime/provider execution',
    }, null, 2));
  } finally {await projector.close();}
});

const childIdentity = {sessionId: 'original-session', turnId: 'original-turn', subagentId: 'original-child-variants',
  subagentType: 'research', moduleId: 'original-module',
  timeline: {version: 1, turnId: 'original-turn', id: 'original-child-event', order: 2, revision: 1}};
const childProjector = new GatewayAgentEventProjector({toolResultArtifacts: {persist() {assert.fail('child detail cannot persist parent tool result');}}});
const childError = childProjector.project({event: {...childIdentity, type: 'subagent_model_event',
  event: {type: 'error', error: {provider: 'original-provider', protocol: 'original-protocol', code: 'original-child-error',
    message: 'Original child model failure', retryable: false}}}, runId: 'parent-run'})[0];

test('W8 batch1 child model error preserves original code without terminating parent', () => {
  const before = structuredClone(childError);
  const [frame] = gatewayEventToFrames(childError, 'web:child-variants', 'pilotdeck');
  assert.equal(frame.kind, 'error');
  assert.equal(frame.code, childError.detail.code);
  assert.equal(frame.content, childError.detail.message);
  assert.equal(frame.terminal, false);
  assert.equal(frame.isSubagentDetail, true);
  assert.equal(frame.subagentId, childIdentity.subagentId);
  assert.equal(frame.runId, 'parent-run');
  assert.deepEqual(frame.timeline, childIdentity.timeline);
  assert.deepEqual(childError, before);
});

test('W8 batch1 child tool result preserves original projected size and failure fields', () => {
  for (const [type, content] of [['success', []], ['error', [{type: 'text', text: 'line one\nline two'}]],
    ['success', [{type: 'text', text: 'HEAD-' + 'x'.repeat(30000) + '-TAIL'}]]]) {
    const result = {type, toolCallId: 'original-child-tool', toolName: 'read_file', content,
      ...(type === 'error' ? {error: {code: 'file_not_found', message: 'Original missing file'}} : {}),
      startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:00.001Z'};
    const source = {...childIdentity, type: 'subagent_tool_result', result};
    const before = structuredClone(source);
    const [event] = childProjector.project({event: source, runId: 'parent-run'});
    const [frame] = gatewayEventToFrames(event, 'web:child-variants', 'pilotdeck');
    assert.equal(frame.kind, 'tool_result'); assert.equal(frame.isSubagentDetail, true);
    assert.equal(frame.toolId, result.toolCallId); assert.equal(frame.toolName, result.toolName);
    assert.equal(frame.content, event.detail.content);
    assert.equal(frame.isError, type === 'error');
    assert.equal(frame.errorCode, event.detail.errorCode);
    assert.equal(frame.resultLineCount, event.detail.resultLineCount);
    assert.equal(frame.resultBytes, event.detail.resultBytes);
    assert.equal(frame.runId, 'parent-run');
    assert.equal(Object.hasOwn(frame, 'terminal'), false);
    assert.deepEqual(source, before);
  }
});

test('W8 batch1 child lifecycle and model failure keep original parent live in both server paths', async () => {
  const lifecycle = [];
  for (const outcome of [{success: true}, {success: false}, {success: false, aborted: true}]) {
    const [event] = childProjector.project({event: {...childIdentity, type: 'subagent_completed', ...outcome, durationMs: 0}, runId: 'parent-run'});
    const [frame] = gatewayEventToFrames(event, 'web:child-variants', 'pilotdeck');
    assert.equal(frame.kind, 'agent_activity');
    assert.equal(frame.state, outcome.aborted ? 'cancelled' : outcome.success ? 'completed' : 'failed');
    assert.equal(frame.parentRunId, 'parent-run');
    assert.equal(frame.durationMs, 0);
    lifecycle.push({event,frame});
  }
  const frames = [], notifications = [];
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => notifications.push(frame));
  const events = [childError, {type: 'assistant_text_delta', runId: 'parent-run', text: 'Parent continues'},
    {type: 'turn_completed', runId: 'parent-run', finishReason: 'completed', resultType: 'success', usage: {}}];
  for (const event of events) forward('always-on:turn-event', {sessionKey: 'web:child-variants-ao', channelKey: 'web', event});
  const result = await runChatViaGateway('Original parent', {sessionId: 'web:child-variants-stream', runId: 'parent-run', projectPath: process.env.TMPDIR},
    {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => ({async *submitTurn() {yield* events;}})});
  assert.equal(result.sawTurnCompleted, true); assert.equal(result.sawGatewayError, false);
  for (const sink of [frames, notifications]) {
    const failure = sink.find(frame => frame.kind === 'error');
    assert.equal(failure.code, childError.detail.code); assert.equal(failure.terminal, false); assert.equal(failure.isSubagentDetail, true);
    assert.equal(sink.find(frame => frame.kind === 'stream_delta' && !frame.isSubagentDetail).content, 'Parent continues');
    assert.equal(sink.filter(frame => frame.kind === 'complete').length, 1);
    assert.equal(sink.find(frame => frame.kind === 'complete').success, true);
  }
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'child-variants.json'), JSON.stringify({childError,lifecycle,frames,notifications,result,
    limits: 'Original projector/Web mapper/ordinary and AlwaysOn paths;controlled canonical events/streams/sinks,not child execution/provider/frontend or universal causal envelope.'}, null, 2));
});

test('W8 batch1 child actual Gateway RPC retains diagnostics and successful original parent completion', async () => {
  const sessionKey = 'web:w8-child-rpc', runId = 'original-child-rpc-run';
  const result = {type: 'success', toolCallId: 'original-rpc-child-tool', toolName: 'read_file',
    content: [{type: 'json', value: {count: 0, done: false}}],
    startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:00.001Z'};
  const session = {sessionId: sessionKey, snapshot: () => ({messages: []}),
    async *submit(_input, options) {
      const identity = {...childIdentity, sessionId: sessionKey, turnId: options.turnId};
      yield {...identity, type: 'input_accepted', messages: []};
      yield {...identity, type: 'subagent_model_event', event: {type: 'error', error: {
        provider: 'original-provider', protocol: 'original-protocol', code: 'original-child-error', message: 'Original RPC child failure', retryable: false}}};
      yield {...identity, type: 'subagent_tool_result', result};
      yield {...identity, type: 'model_event', event: {type: 'text_delta', text: 'Parent RPC continues'}};
      yield {...identity, type: 'turn_completed', result: {type: 'success', stopReason: 'completed', usage: {},
        permissionDenials: [], turns: 1, startedAt: result.startedAt, completedAt: result.completedAt}};
    },
  };
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0, createSession: () => session}));
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'w8-child-rpc-local-only'});
  const client = new GatewayWsClient({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
  const frames = [];
  try {
    await client.connect();
    const outcome = await runChatViaGateway('Original RPC parent', {sessionId: sessionKey, runId, projectPath: process.env.TMPDIR},
      {send: frame => frames.push(frame)}, 'pilotdeck', {getGateway: async () => new RemoteGateway(client)});
    const error = frames.find(frame => frame.kind === 'error');
    assert.equal(error.code, 'original-child-error'); assert.equal(error.terminal, false);
    assert.equal(error.subagentId, childIdentity.subagentId); assert.equal(error.runId, runId);
    const tool = frames.find(frame => frame.kind === 'tool_result');
    assert.equal(tool.content, JSON.stringify(result.content[0].value));
    assert.equal(tool.toolId, result.toolCallId); assert.equal(tool.toolName, result.toolName);
    assert.equal(tool.resultLineCount, 1); assert.equal(tool.resultBytes, Buffer.byteLength(tool.content));
    assert.equal(tool.isSubagentDetail, true); assert.equal(tool.runId, runId);
    assert.equal(frames.find(frame => frame.kind === 'stream_delta' && !frame.isSubagentDetail).content, 'Parent RPC continues');
    assert.equal(frames.filter(frame => frame.kind === 'complete').length, 1);
    assert.equal(frames.find(frame => frame.kind === 'complete').success, true);
    assert.equal(outcome.sawGatewayError, false);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'child-rpc.json'), JSON.stringify({frames,outcome,
      limits: 'Actual original InProcessGateway/SessionRouter/AgentHandle/projector and GatewayServer/WS/RemoteGateway/Web runChat;controlled AgentSession events,no child tool/provider/browser execution or full cleanup guarantee.'}, null, 2));
  } finally {client.close(); await runtime.close(); await gateway.disposeAsync();}
});
