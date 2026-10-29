import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';

const root = process.env.W8_ARTIFACT_ROOT;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));

test('W8 batch1 media canonical tool results reach Web and AlwaysOn with explicit reference-only fallback', async () => {
  const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist: () => undefined}});
  const source = {type: 'tool_result', sessionId: 'owner-session', turnId: 'owner-turn',
    result: {type: 'success', toolCallId: 'original-tool', toolName: 'make_report',
      content: [{type: 'image', mimeType: 'image/png', data: 'aW1hZ2U=', bytes: 5},
        {type: 'file', mimeType: 'application/pdf', path: '/owner/report.pdf'}],
      startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:01.000Z'}};
  const before = structuredClone(source);
  const events = projector.project({event: source, runId: 'original-run'});
  const attachments = events.filter(event => event.type === 'assistant_attachment');
  assert.equal(attachments.length, 2, 'original projector emitted both media facts');
  const delivered = [];
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => delivered.push({session, frame}));
  const observations = [];
  for (const event of attachments) {
    const original = structuredClone(event);
    const frames = gatewayEventToFrames(event, 'web-session', 'pilotdeck');
    assert.equal(frames.length, 1, 'Web cannot silently discard an original attachment');
    const frame = frames[0];
    assert.equal(frame.kind, 'text'); assert.equal(frame.role, 'assistant');
    assert.equal(frame.runId, 'original-run'); assert.equal(frame.sessionId, 'web-session');
    assert.deepEqual(frame.attachment, event.attachment);
    assert.equal(frame.attachment.metadata.toolCallId, 'original-tool');
    assert.equal(frame.attachmentStatus, 'reference-only');
    assert.match(frame.content, /Preview unavailable/);
    if (event.attachment.path) assert.ok(frame.content.includes(event.attachment.path));
    else assert.equal(frame.content.includes('aW1hZ2U='), false, 'binary payload is not readable text');
    forward('always-on:turn-event', {sessionKey: 'web-session', channelKey: 'web', event});
    assert.deepEqual(event, original); observations.push({event, frame});
  }
  assert.equal(delivered.filter(row => row.frame.kind === 'session_created').length, 1);
  assert.equal(delivered.filter(row => row.frame.attachment).length, 2);
  assert.deepEqual(source, before); await projector.close();
  fs.writeFileSync(path.join(root, 'media-owner-chain.json'), JSON.stringify({observations, delivered,
    sourceImmutable: true, realChannels: false, limit: 'Original projector/mapper/AlwaysOn forwarder with controlled sink; no media fetch, native renderer or external delivery'}, null, 2));
});

test('W8 batch1 media text and unusable attachment facts remain visible without claiming accessibility', () => {
  const rows = [
    {type: 'text', source: 'tool_result', name: 'note.txt', content: 'Original text attachment'},
    {type: 'image', source: 'media_reference', path: '/owner/image.png', mimeType: 'image/png'},
    {type: 'unknown', source: 'local_path', name: 'opaque.bin'},
    undefined,
  ];
  const observations = rows.map(attachment => {
    const event = {type: 'assistant_attachment', runId: 'run', attachment};
    const before = structuredClone(event);
    const frames = gatewayEventToFrames(event, 'session', 'pilotdeck');
    assert.equal(frames.length, 1);
    const frame = frames[0];
    assert.equal(frame.kind, 'text'); assert.equal(frame.runId, 'run');
    if (attachment?.type === 'text') {
      assert.ok(frame.content.includes(attachment.content)); assert.equal(frame.attachmentStatus, 'inline-text');
    } else {
      assert.match(frame.content, /unavailable/i);
      assert.equal(frame.attachmentStatus, attachment?.path ? 'reference-only' : 'unavailable');
    }
    assert.deepEqual(event, before);
    return {event, frame};
  });
  fs.writeFileSync(path.join(root, 'media-fallback.json'), JSON.stringify({observations,
    readsOrFetches: 0, accessibilityNotInferred: true}, null, 2));
});
