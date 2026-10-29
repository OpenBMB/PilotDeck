import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayAgentEventProjector} from '../../src/gateway/client/GatewayAgentEventProjector.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';

test('W8 batch1 original terminal results retain success failure cancellation and source diagnostics', async () => {
  const projector = new GatewayAgentEventProjector({toolResultArtifacts: {persist: () => undefined}});
  const usage = {inputTokens: 4, outputTokens: 2};
  const rows = [
    {type: 'error', stopReason: 'model_error', success: false, aborted: false},
    {type: 'success', stopReason: 'completed', success: true, aborted: false},
    {type: 'error', stopReason: 'tool_error', success: false, aborted: false},
    {type: 'error', stopReason: 'prompt_too_long', success: false, aborted: false},
    {type: 'error', stopReason: 'unsupported_recovery', success: false, aborted: false},
    {type: 'max_turns', stopReason: 'max_turns', success: false, aborted: false},
    {type: 'aborted', stopReason: 'aborted_streaming', success: false, aborted: true},
    {type: 'aborted', stopReason: 'aborted_tools', success: false, aborted: true},
  ];
  const observations = [];
  try {
    for (const row of rows) {
      const result = {type: row.type, sessionId: 'owner-session', turnId: 'owner-turn',
        stopReason: row.stopReason, usage, permissionDenials: [], turns: 1,
        startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:01.000Z',
        ...(row.type === 'error' ? {errors: [{code: 'original_failure', message: 'Original diagnostic',
          details: {owner: 'original'}, userHint: 'Original recovery hint'}]} : {})};
      const source = {type: 'turn_completed', sessionId: result.sessionId, turnId: result.turnId, result};
      const before = structuredClone(source);
      const event = projector.project({event: source, runId: 'original-run'}).find(v => v.type === 'turn_completed');
      const frame = gatewayEventToFrames(event, 'web:terminal', 'pilotdeck')[0];
      assert.equal(frame.kind, 'complete');
      assert.equal(frame.success, row.success, row.stopReason + ' must retain original outcome');
      assert.equal(frame.exitCode, row.success ? 0 : 1);
      assert.equal(frame.aborted === true, row.aborted);
      assert.equal(frame.resultType, row.type);
      assert.equal(frame.finishReason, row.stopReason);
      assert.deepEqual(frame.errors, event.errors);
      assert.deepEqual(frame.usage, event.usage);
      assert.equal(frame.runId, 'original-run');
      assert.equal(frame.sessionId, 'web:terminal');
      const delivered = [];
      const forward = createAlwaysOnTurnEventForwarder((session, frame) => delivered.push({session, frame}));
      forward('always-on:turn-event', {sessionKey: 'web:terminal', channelKey: 'web', event});
      const forwarded = delivered.find(v => v.frame.kind === 'complete').frame;
      assert.equal(forwarded.success, row.success);
      assert.equal(forwarded.resultType, row.type);
      assert.deepEqual(forwarded.errors, event.errors);
      assert.deepEqual(source, before);
      observations.push({event, frame, forwarded});
    }
    const legacy = ['completed', 'model_error', 'aborted_tools', 'max_turns', 'future_stop'].map(finishReason => {
      const event = {type: 'turn_completed', runId: 'legacy-run', finishReason, usage};
      const frame = gatewayEventToFrames(event, 'web:terminal', 'pilotdeck')[0];
      assert.equal(frame.success, finishReason === 'completed');
      assert.equal(frame.aborted === true, finishReason === 'aborted_tools');
      return {event, frame};
    });
    const contradictory = gatewayEventToFrames({type: 'turn_completed', resultType: 'error',
      finishReason: 'completed', errors: [{code: 'original_failure'}]}, 'web:terminal', 'pilotdeck')[0];
    assert.equal(contradictory.success, false, 'explicit original error cannot become success from stop reason');
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'terminal-outcomes.json'), JSON.stringify({
      observations, legacy, contradictory, sourceImmutable: true, realChannelSends: 0,
      limit: 'Original projector and Web/AlwaysOn adapter with controlled sink; no provider/runtime result generation or frontend visual claim',
    }, null, 2));
  } finally {await projector.close();}
});
