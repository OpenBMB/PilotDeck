import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {InProcessGateway} from '../../src/gateway/client/InProcessGateway.ts';
import {SessionRouter} from '../../src/gateway/SessionRouter.ts';
import {GatewayTurnEventCoordinator} from '../../src/gateway/client/GatewayTurnEventCoordinator.ts';
import {gatewayEventToFrames, createAlwaysOnTurnEventForwarder} from '../../ui/server/pilotdeck-bridge.js';

test('W8 batch1 original Gateway async hook settlement reaches Web once with invocation and run identity', async () => {
  const sessionKey = 'web:async-hooks';
  const runId = 'original-async-run';
  const steers = [];
  const router = new SessionRouter({idleSweepIntervalMs: 0, createSession: () => ({
    abort() {},
    snapshot: () => ({sessionId: sessionKey, messages: [], usage: {}, status: 'idle', permissionDenials: []}),
    steer: input => { steers.push(input); return {accepted: true}; },
  })});
  const coordinator = new GatewayTurnEventCoordinator();
  const gateway = new InProcessGateway(router, {turnEventCoordinator: coordinator});
  const events = [];
  const delivered = [];
  const forward = createAlwaysOnTurnEventForwarder((session, frame) => delivered.push({session, frame}));
  coordinator.start(sessionKey, runId, event => events.push(event));
  const register = (invocationId, includeHookEvents = true, timeoutMs = 10_000) => gateway.registerAsyncHook({
    sessionKey, hookName: 'original-http-hook', hookEvent: 'UserPromptSubmit', invocationId, includeHookEvents, timeoutMs,
  });
  const submit = (invocationId, key = sessionKey) => gateway.submitAsyncHookResult({
    sessionKey: key, invocationId,
    output: {hookSpecificOutput: {hookEventName: 'UserPromptSubmit', additionalContext: 'Original deferred context'}},
  });
  try {
    await router.getOrCreate({sessionKey, channelKey: 'web'});
    assert.equal(router.beginTurn(sessionKey, runId), true);
    register('original-delivered');
    assert.deepEqual(await submit('original-delivered', 'other-session'), {invocationId: 'original-delivered', status: 'unknown'});
    assert.equal(events.length, 0);
    assert.deepEqual(await submit('original-delivered'), {invocationId: 'original-delivered', status: 'delivered'});
    assert.deepEqual(await submit('original-delivered'), {invocationId: 'original-delivered', status: 'duplicate'});
    assert.equal(events.length, 1);
    assert.equal(steers.length, 1);
    assert.equal(steers[0].itemId, 'async-hook:original-delivered');
    assert.equal(steers[0].turnId, runId);
    assert.match(steers[0].message.content[0].text, /Original deferred context/);
    register('original-expired', true, 1);
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.deepEqual(await submit('original-expired'), {invocationId: 'original-expired', status: 'expired'});
    assert.equal(events.length, 2);
    assert.equal(steers.length, 1);
    register('projection-disabled', false);
    assert.deepEqual(await submit('projection-disabled'), {invocationId: 'projection-disabled', status: 'delivered'});
    assert.equal(events.length, 2);
    assert.equal(steers.length, 2);
    const before = structuredClone(events);
    const frames = events.flatMap(event => {
      assert.equal(event.type, 'hook_async_result');
      assert.equal(event.runId, runId);
      const mapped = gatewayEventToFrames(event, sessionKey, 'pilotdeck');
      assert.equal(mapped.length, 1, 'original async hook result must not disappear at the Web mapper');
      const frame = mapped[0];
      assert.equal(frame.kind, 'status');
      assert.equal(frame.text, `Hook original-http-hook (UserPromptSubmit): ${event.status}`);
      assert.deepEqual(frame.hookExecution, {event: 'hook_async_result', invocationId: event.invocationId,
        hookName: event.hookName, hookEvent: event.hookEvent, status: event.status});
      assert.equal(frame.runId, runId);
      for (const field of ['requestId', 'toolId', 'content', 'success']) assert.equal(frame[field], undefined);
      forward('always-on:turn-event', {sessionKey, channelKey: 'web', event});
      return mapped;
    });
    assert.deepEqual(events.map(x => [x.invocationId, x.status]), [['original-delivered', 'delivered'], ['original-expired', 'expired']]);
    assert.equal(delivered.filter(row => row.frame.hookExecution).length, 2);
    assert.equal(delivered.some(row => ['text', 'tool_result', 'error', 'complete', 'permission_request'].includes(row.frame.kind)), false);
    assert.deepEqual(events, before);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'async-hook.json'), JSON.stringify({
      events, frames, delivered, steers,
      limits: 'Original InProcessGateway/SessionRouter/event coordinator with controlled session steer; actual timer expiry and AlwaysOn controlled sink. No hook HTTP process, provider, browser or full submitTurn.',
    }, null, 2));
  } finally {
    router.endTurn(sessionKey, runId);
    await gateway.disposeAsync();
    await router.shutdown();
  }
});
