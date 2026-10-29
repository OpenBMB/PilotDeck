import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {reconnectBridgeInteraction, disposeGatewayChatOperations} from '../../ui/server/pilotdeck-bridge.js';
import {createGatewayConnectionCache} from '../../ui/server/services/gatewayConnectionCache.js';

test('W8 batch1 replay drain cancels queued reconnect and fences an already queued callback', async () => {
  const timers = new Map();
  let queued, disconnect, connects = 0;
  const gateway = {onDisconnect(callback) {disconnect = callback;}};
  const cache = createGatewayConnectionCache({connect: async () => {connects++; return gateway;},
    shouldReconnect: () => true,
    setTimeoutFn(callback) {queued = callback; timers.set(1, callback); return 1;},
    clearTimeoutFn(id) {timers.delete(id);},
  });
  await cache.get();
  disconnect(new Error('original disconnect'));
  assert.equal(timers.size, 1);
  assert.equal(typeof cache.stopReconnecting, 'function', 'cache needs a shutdown admission boundary');
  await cache.stopReconnecting();
  assert.equal(timers.size, 0);
  queued();
  await new Promise(setImmediate);
  assert.equal(connects, 1);
});

test('W8 batch1 replay drain waits late connection result without rearming notification recovery', async () => {
  let complete;
  const held = new Promise(resolve => {complete = resolve;});
  let connected = 0;
  const cache = createGatewayConnectionCache({connect: () => held, onConnected() {connected++;}, shouldReconnect: () => true});
  const pending = cache.get();
  await new Promise(setImmediate);
  assert.equal(typeof cache.stopReconnecting, 'function');
  let settled = false;
  const stopping = cache.stopReconnecting();
  stopping.then(() => {settled = true;});
  await new Promise(setImmediate);
  assert.equal(settled, false);
  complete({onDisconnect() {}});
  await pending;
  await stopping;
  assert.equal(connected, 0);
});

test('W8 batch1 replay drain waits original in-flight snapshot and refuses late replay', async () => {
  let releaseSnapshot, snapshotStarted;
  const held = new Promise(resolve => {releaseSnapshot = resolve;});
  const started = new Promise(resolve => {snapshotStarted = resolve;});
  const frames = [];
  let reads = 0;
  const state = {sessionKey: 'web:w8-replay-drain', active: true, runId: 'original-run'};
  const gateway = {
    reconnectInteraction: async () => ({outcome: 'reconnected', requests: []}),
    getActiveTurnSnapshot: async () => {
      reads++;
      if (reads === 2) {snapshotStarted(); await held;}
      return {active: true, runId: 'original-run', events: reads === 1 ? [] : [
        {type: 'assistant_delta', delta: 'late original data'},
      ]};
    },
  };
  await reconnectBridgeInteraction({gateway, state, previousBinding: {connectionId: 'original-binding', generation: 1},
    writer: {send: frame => frames.push(frame)}});
  await started;
  const timerState = {sessionKey: 'web:w8-replay-timer', active: true, runId: 'timer-run'};
  let timerReads = 0;
  await reconnectBridgeInteraction({gateway: {
    reconnectInteraction: async () => ({outcome: 'reconnected', requests: []}),
    getActiveTurnSnapshot: async () => {timerReads++; return {active: true, runId: 'timer-run', events: []};},
  }, state: timerState, previousBinding: {connectionId: 'timer-binding', generation: 1}, writer: {send() {}}});
  await new Promise(setImmediate);
  assert.ok(timerState.activeTurnReplayPollTimer, 'original polling actually scheduled a timer');
  let releaseReconnect;
  const reconnectHeld = new Promise(resolve => {releaseReconnect = resolve;});
  const lateReconnect = reconnectBridgeInteraction({gateway: {
    reconnectInteraction: async () => {await reconnectHeld; return {outcome: 'reconnected', requests: []};},
    getActiveTurnSnapshot() {assert.fail('shutdown must fence late reconnect snapshot');},
  }, state: {sessionKey: 'web:w8-held-reconnect'}, previousBinding: {connectionId: 'held-binding', generation: 1}, writer: {send() {}}});
  let settled = false;
  const draining = disposeGatewayChatOperations();
  draining.then(() => {settled = true;});
  try {
    await new Promise(setImmediate);
    assert.equal(settled, false, 'original in-flight replay read must join shutdown');
  } finally {releaseSnapshot(); releaseReconnect();}
  await draining;
  assert.equal((await lateReconnect).outcome, 'skipped');
  await new Promise(setImmediate);
  assert.equal(state.activeTurnReplayPollTimer, null, 'shutdown must not rearm poll timer');
  assert.equal(frames.length, 0, 'late snapshot must not publish replay after shutdown');
  assert.equal(reads, 2);
  assert.equal(timerReads, 2);
  assert.equal(timerState.activeTurnReplayPollTimer, null);
  const skipped = await reconnectBridgeInteraction({gateway, state,
    previousBinding: {connectionId: 'original-binding', generation: 1}, writer: {send() {assert.fail('late replay');}}});
  assert.equal(skipped.outcome, 'skipped');
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'replay-drain.json'), JSON.stringify({
    reads, frames, timerCleared: state.activeTurnReplayPollTimer === null,
    limits: 'Actual original reconnect/replay functions with held Gateway snapshot port; no provider/browser or socket teardown.',
  }, null, 2));
});
