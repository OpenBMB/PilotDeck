import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function fixture() {
  const source = readFileSync('ui/server/pilotdeck-bridge.js', 'utf8');
  const replay = source.slice(source.indexOf('function clearActiveTurnReplayPolling('),
    source.indexOf('/**\n * Reattach the bridge'));
  const activity = source.slice(source.indexOf('function clearActiveRunIfCurrent('),
    source.indexOf('function setPendingGatewayRun('));
  assert.ok(replay.includes('function scheduleActiveTurnReplayPolling('));
  assert.ok(activity.includes('export function setLocalActiveRun('));
  const timers = new Map();
  let nextTimer = 0;
  const api = runInNewContext(`${replay}\n${activity.replaceAll('export ', '')}\n;({ scheduleActiveTurnReplayPolling, clearActiveTurnReplayPolling })`, {
    gatewayEventToFrames: event => [event],
    ACTIVE_TURN_REPLAY_POLL_INTERVAL_MS: 250,
    logUiServerCatch() {}, isGatewayUnavailableError: () => false,
    console: { warn() {} },
    setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
  const oldRead = deferred();
  const currentRead = deferred();
  const oldGateway = { getActiveTurnSnapshot: () => oldRead.promise };
  const currentGateway = { getActiveTurnSnapshot: () => currentRead.promise };
  const state = { sessionKey: 'web:fixture', runId: 'current-run', active: true };
  const frames = [];
  const writer = { send: frame => frames.push(frame) };
  api.scheduleActiveTurnReplayPolling(state, oldGateway, writer, 'pilotdeck');
  api.clearActiveTurnReplayPolling(state);
  api.scheduleActiveTurnReplayPolling(state, currentGateway, writer, 'pilotdeck');
  return { api, oldRead, currentRead, currentGateway, state, frames, timers };
}

for (const terminal of [false, true]) {
  test(`retired ${terminal ? 'terminal' : 'active'} snapshot cannot replace current replay generation`, async () => {
    const f = fixture();
    try {
      f.oldRead.resolve({ active: !terminal, terminal, runId: 'retired-run',
        events: [{ type: 'assistant_text_delta', text: 'retired-output' }] });
      await new Promise(setImmediate);
      assert.equal(f.state.runId, 'current-run');
      assert.equal(f.state.active, true);
      assert.equal(f.state.activeTurnReplayGateway, f.currentGateway);
      assert.equal(f.frames.length, 0);
    } finally {
      f.currentRead.resolve({ active: false, terminal: false, events: [] });
      await new Promise(setImmediate);
      f.api.clearActiveTurnReplayPolling(f.state);
      f.timers.clear();
    }
  });
}
