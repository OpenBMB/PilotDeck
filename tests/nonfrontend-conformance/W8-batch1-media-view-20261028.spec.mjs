import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'vitest';
import {gatewayEventToFrames} from '../../ui/server/pilotdeck-bridge.js';
import {normalizedToChatMessages} from '../../ui/src/components/chat/hooks/useChatMessages.ts';

test('W8 batch1 media fallback survives the original Web message conversion', () => {
  const observations = [];
  for (const attachment of [
    {type: 'file', source: 'tool_result', name: 'report.pdf', path: '/source/report.pdf'},
    {type: 'image', source: 'tool_result', mimeType: 'image/png', content: 'aW1hZ2U='},
    {type: 'unknown', source: 'media_reference', name: 'opaque.bin'},
  ]) {
    const [frame] = gatewayEventToFrames({type: 'assistant_attachment', runId: 'original-run', attachment}, 'session', 'pilotdeck');
    assert.ok(frame);
    const [message] = normalizedToChatMessages([frame]);
    assert.ok(message, 'existing UI conversion must retain a visible fallback');
    assert.equal(message.type, 'assistant'); assert.equal(message.runId, 'original-run');
    assert.equal(message.content, frame.content); assert.match(message.content, /unavailable/i);
    if (attachment.path) assert.ok(message.content.includes(attachment.path));
    observations.push({frame, message});
  }
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'media-view.json'), JSON.stringify({observations,
    originalMessageConverter: true, renderedScreenshot: false, limit: 'Original UI normalization, not browser rendering or rich media preview'}, null, 2));
});
