import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayTurnEventCoordinator} from '../../src/gateway/client/GatewayTurnEventCoordinator.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';

test('W8 batch1 model selection preserves original source metadata and optional settings on Web and AlwaysOn', () => {
  const coordinator = new GatewayTurnEventCoordinator();
  const events = [];
  const delivered = [];
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => delivered.push({session, frame}));
  coordinator.start('web:model-selection', 'original-model-run', event => events.push(event));
  const source = {type: 'model_selection_changed', provider: 'original-provider', model: 'original-model',
    source: 'router', reasoning: 0, temperature: 0, speed: 0,
    timeline: {turnId: 'original-model-turn', revision: 3}, streamBoundary: 'open', streamState: 'open'};
  const before = structuredClone(source);
  try {
    assert.equal(coordinator.emit('web:model-selection', source), true);
    const [event] = events;
    const frames = gatewayEventToFrames(event, 'web:model-selection', 'pilotdeck');
    assert.equal(frames.length, 1);
    const frame = frames[0];
    assert.equal(frame.type, 'model-selection-changed');
    assert.equal(frame.sessionId, 'web:model-selection');
    assert.equal(frame.provider, 'pilotdeck');
    assert.equal(frame.runId, 'original-model-run');
    assert.equal(frame.modelProvider, source.provider);
    assert.equal(frame.model, source.model);
    assert.equal(frame.source, source.source);
    assert.deepEqual(frame.timeline, source.timeline, 'model selection must retain original presentation timeline');
    assert.equal(frame.streamBoundary, source.streamBoundary);
    assert.equal(frame.streamState, source.streamState);
    for (const field of ['reasoning', 'temperature', 'speed']) assert.equal(frame[field], source[field]);
    forward('always-on:turn-event', {sessionKey: 'web:model-selection', channelKey: 'web', event});
    assert.deepEqual(delivered.filter(row => row.frame.type === 'model-selection-changed').map(row => row.frame), frames);
    const [withoutSettings] = gatewayEventToFrames({type: 'model_selection_changed', provider: source.provider,
      model: source.model, source: 'default'}, 'web:model-selection', 'pilotdeck');
    for (const field of ['reasoning', 'temperature', 'speed', 'timeline', 'streamBoundary']) assert.equal(Object.hasOwn(withoutSettings, field), false);
    assert.equal(delivered.some(row => ['text', 'tool_result', 'complete', 'error'].includes(row.frame.kind)), false);
    assert.deepEqual(source, before);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'model-selection.json'), JSON.stringify({source, event,
      frames, delivered, withoutSettings, sourceImmutable: true,
      limits: 'Original event coordinator binds controlled protocol event to selected run; Web mapper and actual AlwaysOn controlled sink. No actual model request or browser.',
    }, null, 2));
  } finally { coordinator.dispose(); }
});
