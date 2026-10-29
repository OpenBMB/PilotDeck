import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {GatewayTurnReplayStore} from '../../src/gateway/client/GatewayTurnReplayStore.ts';
import {GatewayInteractionCoordinator} from '../../src/gateway/client/GatewayInteractionCoordinator.ts';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '../../src/gateway/client/RemoteGateway.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {reconnectBridgeInteraction, disposeGatewayChatOperations} from '../../ui/server/pilotdeck-bridge.js';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function gate() {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};}
async function until(check, description) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {if (check()) return; await delay(10);}
  throw new Error(`Timed out: ${description}`);
}

test('W8 original replay polling fences retired active and terminal RPC snapshots after connection replacement', async () => {
  const observations = [];
  try {
    for (const terminal of [false, true]) {
      const sessionKey = `web:w8-rpc-generation-${terminal}`, store = new GatewayTurnReplayStore();
      const coordinator = new GatewayInteractionCoordinator(), held = gate(), entered = gate(), returned = gate();
      const timeline = [], frames = [], clients = [];
      let reads = 0;
      store.start(sessionKey, 'retired-run');
      store.record(sessionKey, {type: 'assistant_text_delta', runId: 'retired-run', blockId: 'old-block', text: 'old-prefix'});
      const runtime = await startGatewayServer({host: '127.0.0.1', port: 0, token: 'w8-replay-rpc-local-only', gateway: {
        describeServer: () => ({}),
        reconnectInteraction: input => coordinator.reconnect(input), disconnectInteraction: input => coordinator.disconnect(input),
        async getActiveTurnSnapshot(input) {
          reads++;
          if (reads === 2) {
            store.record(sessionKey, {type: 'assistant_text_delta', runId: 'retired-run', blockId: 'old-late', text: 'retired-held-output'});
            if (terminal) store.retainTerminal(sessionKey, 'retired-run');
          }
          const snapshot = store.snapshot(input);
          timeline.push({type: 'snapshot-read', reads, runId: snapshot.runId, terminal: snapshot.terminal ?? false});
          if (reads === 2) {entered.resolve(); await held.promise; returned.resolve();}
          return snapshot;
        },
      }});
      const connect = async () => {
        const client = new GatewayWsClient({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
        clients.push(client); await client.connect(); return {client, remote: new RemoteGateway(client)};
      };
      const state = {sessionKey, runId: 'retired-run', active: true}, writer = {send: frame => frames.push(frame)};
      try {
        const first = await connect();
        const initial = await first.remote.reconnectInteraction({sessionKey});
        assert.equal(initial.outcome, 'no_pending');
        await reconnectBridgeInteraction({gateway: first.remote, state, previousBinding: first.client.interactionBinding, writer});
        await entered.promise;
        const second = await connect();
        store.start(sessionKey, 'current-run');
        store.record(sessionKey, {type: 'assistant_text_delta', runId: 'current-run', blockId: 'current-block', text: 'current-prefix'});
        const replacement = await reconnectBridgeInteraction({gateway: second.remote, state,
          previousBinding: first.client.interactionBinding, writer});
        assert.equal(replacement.outcome, 'reconnected');
        await until(() => state.activeTurnReplayPollTimer !== null && state.activeTurnReplayPollTimer !== undefined, 'current polling timer');
        const count = frames.length, generation = state.activeTurnReplayGeneration;
        assert.equal(state.runId, 'current-run'); assert.equal(state.activeTurnReplayGateway, second.remote);
        held.resolve(); await returned.promise; await delay(80);
        assert.equal(frames.length, count); assert.equal(state.runId, 'current-run'); assert.equal(state.active, true);
        assert.equal(frames.some(frame => frame.content === 'retired-held-output'), false);
        assert.equal(state.activeTurnReplayGateway, second.remote); assert.equal(state.activeTurnReplayGeneration, generation);
        store.record(sessionKey, {type: 'assistant_text_delta', runId: 'current-run', blockId: 'current-next', text: 'current-after-release'});
        await until(() => frames.some(frame => frame.content === 'current-after-release'), 'replacement poll positive control');
        assert.equal(frames.filter(frame => frame.content === 'current-after-release').length, 1);
        assert.equal(frames.filter(frame => frame.content === 'current-prefix').length, 1);
        store.retainTerminal(sessionKey, 'current-run');
        await until(() => state.activeTurnReplayGateway === null, 'current terminal clears polling');
        assert.equal(state.active, false);
        timeline.push({type: 'replacement-confirmed', staleFramesAfterRelease: frames.length - count - 1, generation,
          currentRunCleared: state.active === false, currentTimerCleared: state.activeTurnReplayPollTimer === null});
        observations.push({terminal, frames, reads, timeline, firstBinding: first.client.interactionBinding,
          secondBinding: second.client.interactionBinding});
      } finally {
        held.resolve();
        for (const client of clients) {
          const disconnected = new Promise(resolve => client.onDisconnect(resolve)); client.close(); await disconnected;
        }
        await runtime.close(); store.dispose(); coordinator.dispose('fixture complete');
      }
    }
  } finally {await disposeGatewayChatOperations();}
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'replay-rpc-generation.json'), JSON.stringify({runtime: process.version,
    observations, scope: 'Full original bridge polling with actual local Gateway RPC, native interaction coordinator and replay store. Store seeded directly; no provider execution/full Web process/browser or durable recovery claim.'}, null, 2));
});

test('W8 initial reconnect snapshot must not publish after a replacement RPC binding owns the view', async () => {
  const sessionKey = 'web:w8-rpc-initial-replacement', store = new GatewayTurnReplayStore();
  const coordinator = new GatewayInteractionCoordinator(), held = gate(), entered = gate();
  const frames = [], clients = [], timeline = [];
  let reads = 0, pending, failure;
  store.start(sessionKey, 'retired-run');
  store.record(sessionKey, {type: 'assistant_text_delta', runId: 'retired-run', text: 'retired-initial-output'});
  const runtime = await startGatewayServer({host: '127.0.0.1', port: 0, token: 'w8-initial-rpc-local-only', gateway: {
    describeServer: () => ({}), reconnectInteraction: input => coordinator.reconnect(input),
    disconnectInteraction: input => coordinator.disconnect(input),
    async getActiveTurnSnapshot(input) {
      const snapshot = store.snapshot(input); reads++;
      timeline.push({type: 'read', reads, runId: snapshot.runId});
      if (reads === 1) {entered.resolve(); await held.promise;}
      return snapshot;
    },
  }});
  const connect = async () => {
    const client = new GatewayWsClient({url: runtime.wsUrl, token: runtime.token, clientName: 'web'});
    clients.push(client); await client.connect(); return {client, remote: new RemoteGateway(client)};
  };
  const state = {sessionKey, active: true, runId: 'retired-run'}, writer = {send: frame => frames.push(frame)};
  try {
    const first = await connect(); await first.remote.reconnectInteraction({sessionKey});
    pending = reconnectBridgeInteraction({gateway: first.remote, state, previousBinding: first.client.interactionBinding,
      writer, schedulePolling: false});
    await entered.promise;
    const second = await connect(); store.start(sessionKey, 'current-run');
    store.record(sessionKey, {type: 'assistant_text_delta', runId: 'current-run', text: 'current-initial-output'});
    const replacement = await reconnectBridgeInteraction({gateway: second.remote, state,
      previousBinding: first.client.interactionBinding, writer, schedulePolling: false});
    assert.equal(replacement.outcome, 'reconnected'); assert.equal(state.runId, 'current-run');
    timeline.push({type: 'replacement-complete', runId: state.runId, frames: frames.length});
    held.resolve(); await pending;
    timeline.push({type: 'retired-initial-returned', runId: state.runId, frames: frames.length,
      originalBindingStillCurrent: coordinator.getBinding(sessionKey)?.connectionId === first.client.interactionBinding.connectionId});
    assert.equal(frames.some(frame => frame.content === 'retired-initial-output'), false,
      'retired initial snapshot cannot publish after new binding completed');
    assert.equal(state.runId, 'current-run', 'old reconnect cannot overwrite replacement run');
  } catch (error) {failure = error.stack; throw error;}
  finally {
    held.resolve(); await Promise.allSettled([pending]); await disposeGatewayChatOperations();
    for (const client of clients) {
      const disconnected = new Promise(resolve => client.onDisconnect(resolve)); client.close(); await disconnected;
    }
    await runtime.close(); store.dispose(); coordinator.dispose('fixture complete');
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'replay-rpc-initial.json'), JSON.stringify({runtime: process.version,
      frames, timeline, reads, finalRun: state.runId, failure: failure ?? null,
      scope: 'Original initial reconnect function, actual Gateway RPC/native coordinator/replay store. Direct store seeding and controlled reply hold; no provider/full Web/browser claim.'}, null, 2));
  }
});
