import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {act, cleanup, renderHook} from '../../ui/node_modules/@testing-library/react/dist/index.js';
import {afterEach, test, vi} from 'vitest';
import {gatewayEventToFrames} from '../../ui/server/pilotdeck-bridge.js';
import {useChatRealtimeHandlers} from '../../ui/src/components/chat/hooks/useChatRealtimeHandlers.ts';
import {useSessionStore} from '../../ui/src/stores/useSessionStore.ts';
import {GatewayUserDialogChannel} from '../../src/gateway/user-dialog/GatewayUserDialogChannel.ts';
import {GatewayUserDialogBus} from '../../src/gateway/user-dialog/GatewayUserDialogBus.ts';

const socket = vi.hoisted(() => ({listener: null, sendMessage: vi.fn()}));
vi.mock('../../ui/src/contexts/WebSocketContext.tsx', () => ({
  useWebSocket: () => ({sendMessage: socket.sendMessage, subscribe(listener) {
    socket.listener = listener;
    return () => {socket.listener = null;};
  }}),
}));
afterEach(cleanup);

test('W8 batch1 guidance consumer records original legacy-frame omission with positive control', async () => {
  const sessionId = 'web:original-guidance-session';
  const runId = 'original-guidance-run';
  const {result} = renderHook(useSessionStore);
  const store = result.current;
  const append = vi.spyOn(store, 'appendRealtime');
  const timeline = vi.spyOn(store, 'applyTimelineMessage');
  const callbacks = Object.fromEntries(['setCurrentSessionId', 'setIsLoading', 'setSessionRuntimeState',
    'setActiveRunId', 'setCanAbortSession', 'setIsAborting', 'setClaudeStatus', 'setPilotDeckStatus',
    'setTokenBudget', 'onSessionProcessing', 'onSessionInactive', 'onSessionNotProcessing']
    .map(name => [name, vi.fn()]));
  let pending = [];
  const setPendingPermissionRequests = vi.fn(update => {
    pending = typeof update === 'function' ? update(pending) : update;
  });
  const hook = renderHook(() => useChatRealtimeHandlers({provider: 'pilotdeck',
    selectedProject: {name: 'original-project', fullPath: '/tmp/w8-guidance-only'},
    selectedSession: {id: sessionId}, currentSessionId: sessionId, activeRunId: runId,
    pendingViewSessionRef: {current: null}, sessionStore: store,
    ...callbacks, setPendingPermissionRequests}));
  assert.equal(typeof socket.listener, 'function');
  const emitted = [];
  let publish;
  const published = new Promise(resolve => {publish = resolve;});
  const abort = new AbortController();
  const channel = new GatewayUserDialogChannel({sessionKey: sessionId,
    projectKey: '/tmp/w8-guidance-only', bus: new GatewayUserDialogBus(),
    emit(event) {emitted.push(event); if (event.type === 'user_dialog_request') publish();}});
  const answer = channel.requestConfirm({toolCallId: 'original-tool', toolName: 'request_user_confirm',
    prompt: 'Original confirmation', defaultValue: false, signal: abort.signal});
  await published;
  abort.abort('fixture-cancel');
  assert.equal((await answer).type, 'cancelled');
  assert.deepEqual(emitted.map(event => event.type), ['user_dialog_request', 'user_dialog_cancelled']);
  const events = [{type: 'prompt_suggestion', suggestion: 'Inspect the local result'}, ...emitted];
  const observations = [];
  for (const event of events) {
    const frames = gatewayEventToFrames({...event, runId}, sessionId, 'pilotdeck');
    assert.equal(frames.length, 1);
    assert.equal(frames[0].kind, undefined);
    act(() => {for (const frame of frames) socket.listener(frame);});
    const callbackCalls = Object.fromEntries(Object.entries(callbacks).map(([key, fn]) => [key, fn.mock.calls.length]));
    assert(Object.values(callbackCalls).every(count => count === 0));
    assert.equal(setPendingPermissionRequests.mock.calls.length, 0);
    assert.equal(append.mock.calls.length, 0);
    assert.equal(timeline.mock.calls.length, 0);
    assert.deepEqual(store.getMessages(sessionId), []);
    observations.push({event, frame: frames[0], callbackCalls, appendCalls: 0, timelineCalls: 0,
      pendingCalls: 0, visibleStoreMessages: 0, classification: 'IGNORED_AT_LEGACY_DEFAULT_RETURN'});
  }
  const [control] = gatewayEventToFrames({type: 'permission_request', runId,
    requestId: 'positive-control-permission', toolName: 'Read', payload: {path: '/tmp/control'}}, sessionId, 'pilotdeck');
  act(() => socket.listener(control));
  assert.equal(pending.length, 1);
  assert.equal(pending[0].requestId, 'positive-control-permission');
  assert.equal(setPendingPermissionRequests.mock.calls.length, 1);
  assert(append.mock.calls.length + timeline.mock.calls.length > 0);
  assert(callbacks.setIsLoading.mock.calls.length > 0);
  hook.unmount();
  assert.equal(socket.listener, null);
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'guidance-consumer.json'), JSON.stringify({
    observations, control: {frame: control, pendingRequestId: pending[0].requestId,
      pendingCalls: setPendingPermissionRequests.mock.calls.length,
      appendCalls: append.mock.calls.length, timelineCalls: timeline.mock.calls.length},
    disposition: 'NOT_PASS_EVIDENCE_INSUFFICIENT',
    scope: 'Actual Gateway dialog channel/bus emits request+cancel, bridge mapper, React hook and original session store; controlled suggestion, WebSocket subscription and jsdom. Observation assertion pass records missing consumer behavior, not product acceptance.',
    limits: 'No actual browser, visual rendering, live Gateway, generic dialog recovery/lease response or provider generation/opt-in execution.',
  }, null, 2) + '\n');
});
