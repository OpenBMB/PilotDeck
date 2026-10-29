import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {HookExecutionEventBus} from '../../src/extension/hooks/events/HookExecutionEventBus.ts';
import {createGatewayHookExecutionProjection, createGatewaySdkHookExecutionProjection} from '../../src/gateway/hooks/GatewayHookExecutionProjection.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';

for (const sdk of [false, true]) {
  test(`W8 batch1 original ${sdk ? 'SDK' : 'ordinary'} hook lifecycle remains transient with exact outcome and session scope`, () => {
    const bus = new HookExecutionEventBus();
    const events = [];
    const delivered = [];
    const forward = createAlwaysOnTurnEventForwarder((session, frame) => delivered.push({session, frame}));
    const project = sdk ? createGatewaySdkHookExecutionProjection : createGatewayHookExecutionProjection;
    const registration = bus.subscribe(project({sessionKey: 'web:hooks', emit: event => {
      events.push({...event, runId: 'original-hook-run', timeline: {turnId: 'hook-turn', revision: events.length + 1}});
      return true;
    }}));
    const source = {type: 'started', sessionId: 'web:hooks', hookName: 'original-hook', hookEvent: 'PreToolUse'};
    const before = structuredClone(source);
    try {
      bus.emit({...source, sessionId: 'other-session'});
      assert.equal(events.length, 0);
      bus.emit(source);
      for (const outcome of ['success', 'blocking', 'non_blocking_error', 'cancelled', 'timeout']) {
        bus.emit({...source, type: 'response', outcome, exitCode: outcome === 'success' ? 0 : 2,
          stdout: 'original stdout', stderr: 'original stderr', asyncInvocationId: 'original-async', asyncTimeoutMs: 321});
      }
      assert.equal(events.length, 6);
      const frames = events.flatMap(event => {
        const mapped = gatewayEventToFrames(event, 'web:hooks', 'pilotdeck');
        assert.equal(mapped.length, 1, 'original hook lifecycle must not disappear at the Web mapper');
        const frame = mapped[0];
        assert.equal(frame.kind, 'status');
        assert.equal(frame.runId, event.runId);
        assert.deepEqual(frame.timeline, event.timeline);
        assert.equal(frame.canInterrupt, true);
        assert.equal(frame.toolId, undefined);
        assert.equal(frame.requestId, undefined);
        assert.equal(frame.content, undefined);
        assert.equal(frame.success, undefined);
        const detail = sdk ? Object.fromEntries(Object.entries(event).filter(([key]) => !['type', 'runId', 'timeline'].includes(key))) : event.detail;
        assert.deepEqual(frame.hookExecution, {event: event.type === 'agent_status' ? event.event : event.type, ...detail});
        assert.equal(frame.text, event === events[0] ? 'Hook original-hook started (PreToolUse)' : `Hook original-hook (PreToolUse): ${detail.outcome}`);
        if (!sdk) {
          assert.equal(frame.hookExecution.stdout, undefined);
          assert.equal(frame.hookExecution.stderr, undefined);
          assert.equal(frame.hookExecution.asyncInvocationId, undefined);
        }
        forward('always-on:turn-event', {sessionKey: 'web:hooks', channelKey: 'web', event});
        return mapped;
      });
      assert.equal(delivered.filter(row => row.frame.hookExecution).length, 6);
      assert.equal(delivered.some(row => ['text', 'tool_result', 'error', 'complete', 'permission_request'].includes(row.frame.kind)), false);
      assert.deepEqual(source, before);
      fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, `hook-${sdk ? 'sdk' : 'ordinary'}.json`), JSON.stringify({
        source, events, frames, delivered,
        limits: 'Original event bus and Gateway projections with controlled lifecycle inputs; actual AlwaysOn forwarder sink. No actual hook process or asynchronous native admission execution.',
      }, null, 2));
    } finally { registration.dispose(); bus.dispose(); }
  });
}
