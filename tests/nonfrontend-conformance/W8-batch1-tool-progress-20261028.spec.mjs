import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';

test('W8 batch1 original transient tool progress reaches Web and AlwaysOn as status without a tool result', async () => {
  const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist: () => assert.fail('progress must not persist a result')}});
  const source = {type: 'tool_progress', sessionId: 'source-session', turnId: 'source-turn',
    toolCallId: 'original-tool-call', toolName: 'execute_command', message: 'Received 2048 bytes',
    metadata: {bytes: 2048, stream: 'stdout'}, createdAt: '2026-10-28T00:00:00.000Z',
    timeline: {turnId: 'source-turn', revision: 4}, streamBoundary: 'open'};
  const before = structuredClone(source);
  const delivered = [];
  try {
    const [event] = projector.project({event: source, runId: 'original-run'});
    assert.equal(event.type, 'tool_progress');
    const frames = gatewayEventToFrames(event, 'web:progress', 'pilotdeck');
    assert.equal(frames.length, 1, 'original progress must not disappear at the Web mapper');
    const frame = frames[0];
    assert.equal(frame.kind, 'status');
    assert.equal(frame.text, source.message);
    assert.equal(frame.toolId, source.toolCallId);
    assert.equal(frame.toolName, source.toolName);
    assert.deepEqual(frame.toolProgress, {message: source.message, metadata: source.metadata, createdAt: source.createdAt});
    assert.equal(frame.runId, 'original-run');
    assert.deepEqual(frame.timeline, source.timeline);
    assert.equal(frame.streamBoundary, source.streamBoundary);
    assert.equal(frame.timestamp, source.createdAt);
    assert.equal(frame.canInterrupt, true);
    assert.equal(frame.content, undefined);
    assert.equal(frame.success, undefined);
    const forward = createAlwaysOnTurnEventForwarder((session, value) => delivered.push({session, frame: value}));
    forward('always-on:turn-event', {sessionKey: 'web:progress', channelKey: 'web', event});
    const progress = delivered.filter(row => row.frame.toolProgress);
    assert.equal(progress.length, 1);
    assert.equal(progress[0].frame.kind, 'status');
    assert.equal(progress[0].frame.toolId, source.toolCallId);
    assert.deepEqual(progress[0].frame.toolProgress, frame.toolProgress);
    assert.equal(delivered.some(row => ['text', 'tool_result', 'complete'].includes(row.frame.kind)), false);
    assert.deepEqual(source, before);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'tool-progress.json'), JSON.stringify({
      source, event, frames, delivered, sourceImmutable: true,
      limits: 'Original projector and Web mapper plus controlled AlwaysOn sink; transient status only, no browser or real tool execution',
    }, null, 2));
  } finally { await projector.close(); }
});
