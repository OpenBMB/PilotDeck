import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {gatewayEventToFrames} from '../../ui/server/pilotdeck-bridge.js';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';

const root = process.env.W8_ARTIFACT_ROOT;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
const save = (name, value) => fs.writeFileSync(path.join(root, name + '.json'), JSON.stringify(value, null, 2));
const gate = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};

test('W8 batch1 replacement projector rebuilds from the same canonical fact after old drain', async () => {
  const draining = gate(); const writes = [], lifecycle = [];
  const store = name => ({persist(input) {writes.push({name, ...input}); return `/advisory/${name}.txt`;},
    async drain() {lifecycle.push(name); if (name === 'old') await draining.promise;}});
  const old = new GatewayAgentEventProjector({toolResultArtifacts: store('old')});
  const event = {type: 'tool_result', sessionId: 'owner-session', turnId: 'owner-turn',
    timeline: {version: 1, turnId: 'owner-turn', id: 'tool-block', order: 3, revision: 9},
    result: {type: 'success', toolCallId: 'owner-tool', toolName: 'read_file',
      content: [{type: 'text', text: 'original saved result'}],
      startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:01.000Z'}};
  const before = structuredClone(event);
  const input = {event, runId: 'owner-run'};
  const first = old.project(input)[0];
  const closed = old.close(); assert.equal(old.close(), closed);
  try {
    const invalidated = old.project(input)[0];
    assert.equal(invalidated.resultPath, undefined); assert.equal(writes.length, 1);
    const replacement = new GatewayAgentEventProjector({toolResultArtifacts: store('new')});
    const rebuilt = replacement.project(input)[0];
    assert.equal(rebuilt.resultPath, '/advisory/new.txt');
    assert.deepEqual({...rebuilt, resultPath: first.resultPath}, first);
    assert.deepEqual(event, before);
    assert.deepEqual(writes.map(({name, ...fact}) => fact), [
      {sessionId: 'owner-session', turnId: 'owner-turn', toolCallId: 'owner-tool', text: 'original saved result'},
      {sessionId: 'owner-session', turnId: 'owner-turn', toolCallId: 'owner-tool', text: 'original saved result'},
    ]);
    await replacement.close(); draining.resolve(); await closed;
    save('projector-replacement', {first, invalidated, rebuilt, writes, lifecycle,
      authorityUnchanged: true, limit: 'Original projector with controlled borrowed artifact store; no durable replay cursor or transcript transaction'});
  } finally {draining.resolve(); await closed;}
});

test('W8 batch1 valid config replacement recovers after invalid input and retired realpath cannot install watchers', {timeout: 10000}, async () => {
  const directory = path.join(root, 'config-recovery'); fs.mkdirSync(directory);
  const config = path.join(directory, 'pilotdeck.yaml');
  fs.writeFileSync(config, 'schemaVersion: 1\ncustomEnv:\n  W8_BATCH1_VALUE: initial\n');
  process.env.PILOTDECK_CONFIG_PATH = config;
  const watcher = await import('../../ui/server/services/pilotdeckConfigWatcher.js');
  const entered = gate(), release = gate(), events = [], retired = [];
  const realpath = fsp.realpath;
  let held = false, waiting;
  const nextEvent = () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('config publication deadline')), 3000);
    waiting = value => {clearTimeout(timer); resolve(value);};
  });
  const replace = text => {fs.writeFileSync(config + '.next', text); fs.renameSync(config + '.next', config);};
  try {
    fsp.realpath = async (...args) => {
      if (!held && args[0] === config) {held = true; entered.resolve(); await release.promise;}
      return realpath(...args);
    };
    const oldStart = watcher.startPilotDeckConfigWatcher({onEvent: event => retired.push(event)});
    await entered.promise; watcher.stopPilotDeckConfigWatcher();
    await watcher.startPilotDeckConfigWatcher({onEvent: event => {events.push(event); waiting?.(event); waiting = null;}});
    release.resolve(); await oldStart;
    let published = nextEvent(); replace('schemaVersion: [broken');
    assert.equal((await published).validation.valid, false);
    assert.equal(process.env.W8_BATCH1_VALUE, undefined);
    published = nextEvent(); replace('schemaVersion: 1\ncustomEnv:\n  W8_BATCH1_VALUE: recovered-current\n');
    const recovered = await published;
    assert.equal(recovered.validation.valid, true);
    assert.equal(recovered.config.customEnv.W8_BATCH1_VALUE, 'recovered-current');
    assert.equal(process.env.W8_BATCH1_VALUE, 'recovered-current');
    assert.deepEqual(retired, []); assert.equal(events.length, 2);
    assert.equal(fs.readFileSync(config, 'utf8'), 'schemaVersion: 1\ncustomEnv:\n  W8_BATCH1_VALUE: recovered-current\n');
    save('config-recovery', {events, retired, heldRealpath: true, nativeFsWatch: true,
      limit: 'Current file content and process-env projection; stat size/mtime signature is process-local, not a durable business watermark'});
  } finally {release.resolve(); fsp.realpath = realpath; watcher.stopPilotDeckConfigWatcher(); delete process.env.W8_BATCH1_VALUE;}
});

test('W8 batch1 Web projection preserves selected timeline request tool parent and retry identities', () => {
  const timeline = {version: 1, turnId: 'origin-child-turn', id: 'block-2', previousId: 'block-1', order: 2, revision: 7, offset: 0};
  const streamBoundary = {turnId: 'origin-child-turn', through: 2, revision: 8};
  const rows = [
    [{type: 'assistant_text_delta', text: 'delta', blockId: 'block-2', timeline}, 'stream_delta'],
    [{type: 'assistant_block', text: 'snapshot', blockId: 'block-2', kind: 'text', timeline}, 'text'],
    [{type: 'assistant_thinking_delta', text: 'thinking', blockId: 'block-2', timeline}, 'thinking'],
    [{type: 'assistant_stream_end', streamBoundary}, 'stream_end'],
    [{type: 'permission_request', requestId: 'request-1', toolName: 'read_file', payload: {}}, 'permission_request'],
    [{type: 'elicitation_request', requestId: 'request-2', toolCallId: 'tool-2', toolName: 'ask_user_question', questions: []}, 'permission_request'],
    [{type: 'elicitation_cancelled', requestId: 'request-2'}, 'permission_cancelled'],
    [{type: 'tool_call_started', toolCallId: 'tool-3', name: 'read_file', argsPreview: '{}'}, 'tool_use'],
    [{type: 'tool_call_finished', toolCallId: 'tool-3', toolName: 'read_file', ok: true, resultPreview: 'done'}, 'tool_result'],
    [{type: 'agent_status', event: 'retry_progress', detail: {attempt: 2, maxAttempts: 3, delayMs: 10, reason: 'rate_limit', provider: 'fixture', model: 'fixture-model'}}, 'status'],
    [{type: 'agent_status', event: 'subagent_thinking_delta', timeline, detail: {subagentId: 'child', blockId: 'block-2', text: 'child thinking'}}, 'thinking'],
    [{type: 'agent_status', event: 'compact_completed', detail: {compactionId: 'compact-1', trigger: 'auto', preTokens: 100, postTokens: 40}}, 'compact_boundary'],
    [{type: 'turn_completed', finishReason: 'stop', usage: {}}, 'complete'],
  ];
  const evidence = [];
  for (const [fields, kind] of rows) {
    const event = {...fields, runId: 'parent-run', moduleId: 'origin-module'};
    const before = structuredClone(event);
    const frames = gatewayEventToFrames(event, 'web-session', 'pilotdeck');
    assert.equal(frames.length, 1); const frame = frames[0];
    assert.equal(frame.kind, kind); assert.equal(frame.runId, event.runId);
    assert.equal(frame.sessionId, 'web-session'); assert.equal(frame.moduleId, 'origin-module');
    if (event.timeline) assert.deepEqual(frame.timeline, timeline);
    if (event.streamBoundary) assert.deepEqual(frame.streamBoundary, streamBoundary);
    if (event.requestId) assert.equal(frame.requestId, event.requestId);
    if (event.toolCallId) assert.equal(frame.toolId || frame.toolCallId, event.toolCallId);
    if (event.event === 'retry_progress') assert.deepEqual(frame.retryProgress, event.detail);
    if (event.event === 'subagent_thinking_delta') assert.equal(frame.subagentId, 'child');
    if (event.event === 'compact_completed') assert.equal(gatewayEventToFrames(event, 'web-session', 'pilotdeck')[0].id, frame.id);
    assert.deepEqual(event, before);
    evidence.push({eventType: event.type, statusEvent: event.event, frame});
  }
  assert.deepEqual(gatewayEventToFrames({type: 'steer_unapplied', itemId: 'item'}, 'web-session', 'pilotdeck'), []);
  save('web-identities', {evidence, logicalOperation: 'parent-run for selected turn-scoped frames', sender: 'Gateway -> Web normalized frame',
    parent: 'parent run retained with original child timeline and subagentId', retry: 'original retry_progress attempt copied',
    missing: ['No universal domain eventId/producer/sequence envelope in GatewayTurnScopedEventMetadata', 'Timeline revision is a UI coordinate, not a durable source watermark', 'Generated normalized message id is not an original event identity', 'Selected kinds only; no complete Gateway kind or native Desktop domain forwarding proof']});
});
