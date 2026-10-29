import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';

test('W8 batch1 original resolved permission denial remains visible without a new approval or tool result', async () => {
  const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist: () => assert.fail('denial status must not persist a result')}});
  const source = {type: 'permission_denied', sessionId: 'source-session', turnId: 'source-turn',
    toolName: 'execute_command', reason: 'Command is outside the allowed scope',
    timeline: {turnId: 'source-turn', revision: 5}, streamBoundary: 'open'};
  const before = structuredClone(source);
  const delivered = [];
  try {
    const [event] = projector.project({event: source, runId: 'original-run'});
    assert.equal(event.type, 'permission_denied');
    const frames = gatewayEventToFrames(event, 'web:denied', 'pilotdeck');
    assert.equal(frames.length, 1, 'resolved denial must not disappear at the Web mapper');
    const frame = frames[0];
    assert.equal(frame.kind, 'status');
    assert.equal(frame.text, `Permission denied for ${source.toolName}: ${source.reason}`);
    assert.equal(frame.toolName, source.toolName);
    assert.deepEqual(frame.permissionDenied, {toolName: source.toolName, reason: source.reason});
    assert.equal(frame.runId, 'original-run');
    assert.deepEqual(frame.timeline, source.timeline);
    assert.equal(frame.streamBoundary, source.streamBoundary);
    assert.equal(frame.canInterrupt, true);
    for (const field of ['requestId', 'toolId', 'content', 'success']) assert.equal(frame[field], undefined);
    const forward = createAlwaysOnTurnEventForwarder((session, value) => delivered.push({session, frame: value}));
    forward('always-on:turn-event', {sessionKey: 'web:denied', channelKey: 'web', event});
    const denial = delivered.filter(row => row.frame.permissionDenied);
    assert.equal(denial.length, 1);
    assert.equal(denial[0].frame.kind, 'status');
    assert.deepEqual(denial[0].frame.permissionDenied, frame.permissionDenied);
    assert.equal(delivered.some(row => ['permission_request', 'permission_cancelled', 'text', 'tool_result', 'error', 'complete'].includes(row.frame.kind)), false);
    assert.deepEqual(source, before);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'permission-denied.json'), JSON.stringify({
      source, event, frames, delivered, sourceImmutable: true,
      limits: 'Original projector and Web mapper plus controlled AlwaysOn sink; existing resolved denial status only, no permission decision or browser execution',
    }, null, 2));
  } finally { await projector.close(); }
});
