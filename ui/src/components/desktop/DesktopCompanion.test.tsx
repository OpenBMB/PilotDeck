// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { CompanionRead } from '../../../shared/companion';
import type { Project } from '../../types/app';
import { createSessionIndicatorStore } from '../app-shell/useSessionIndicators';
import DesktopCompanion from './DesktopCompanion';
import { companionTasks } from './useCompanionEnabled';

const { sendMessage, ws } = vi.hoisted(() => ({ sendMessage: vi.fn(() => true), ws: { url: 'ws://localhost/ws' } }));
vi.mock('../../contexts/WebSocketContext', () => ({ useWebSocket: () => ({ isConnected: true, sendMessage, ws }) }));
vi.mock('../chat/hooks/useChatModelSelection', () => ({
  useChatModelSelection: () => ({ isModelSelectionReady: true, modelSelection: { mode: 'auto' } }),
}));
vi.mock('../chat/hooks/useChatPermissionMode', () => ({
  useChatPermissionMode: () => ({ isPermissionModeReady: true, permissionMode: 'default' }),
}));

afterEach(() => { cleanup(); delete window.pilotdeckDesktop; vi.clearAllMocks(); vi.unstubAllGlobals(); });

it.each(['7', '8'])('uses the authenticated snapshot for local previews and rejects a mismatched observer (%s)', async observed => {
  const outgoing: string[] = [];
  let receive: (frame: object) => void;
  const closed = vi.fn();
  vi.stubGlobal('WebSocket', class {
    onmessage!: (event: { data: string }) => void;
    send(text: string) { outgoing.push(JSON.parse(text).type); }
    close = closed;
    constructor() { receive = frame => this.onmessage({ data: JSON.stringify(frame) }); }
  });
  const publish = vi.fn(async (_activity: any) => {});
  window.pilotdeckDesktop = { publishCompanion: publish } as unknown as Window['pilotdeckDesktop'];
  const store = createSessionIndicatorStore('local', undefined);
  const activity = { sessionId: 'a', runId: 'r1', processing: true };
  store.receive({ type: 'session-activity-snapshot', scope: '7', activities: [activity] });
  const indicators = { ...store, ...store.getSnapshot() };
  const { unmount } = render(<DesktopCompanion scope="local" names={{}} projects={[]} indicators={indicators} />);
  act(() => {
    receive({ type: 'session-activity-snapshot', scope: observed, activities: [activity] });
    receive({ ...activity, kind: 'tool_use', toolName: 'web_search', toolInput: { query: '北京天气' } });
    receive({ ...activity, runId: 'stale', kind: 'tool_use', toolName: 'Bash' });
  });
  const task = publish.mock.calls.at(-1)?.[0].tasks[0];
  if (observed === '7') {
    expect(outgoing).toEqual(['watch-session']);
    expect(task.progress).toMatchObject({ phase: 'searching', target: '北京天气' });
  } else {
    expect(outgoing).toHaveLength(0);
    expect(task.progress).toBeUndefined();
  }
  unmount();
  expect(closed).toHaveBeenCalled();
});

it('sends legacy quick chat only through the verified observer, never the foreground composer', () => {
  const sent: any[] = [];
  let submit: (text: string, scope: string) => boolean;
  let receive: (frame: object) => void;
  vi.stubGlobal('WebSocket', class {
    static OPEN = 1;
    readyState = 1;
    onmessage!: (event: { data: string }) => void;
    send(text: string) { sent.push(JSON.parse(text)); }
    close() { this.readyState = 3; }
    constructor() { receive = frame => this.onmessage({ data: JSON.stringify(frame) }); }
  });
  window.pilotdeckDesktop = {
    publishCompanion: async () => {},
    onCompanionSubmit: (callback: typeof submit) => { submit = callback; return () => {}; },
  } as unknown as Window['pilotdeckDesktop'];
  const store = createSessionIndicatorStore('local', undefined);
  const snapshot = { type: 'session-activity-snapshot', scope: '7', activities: [] };
  store.receive(snapshot);
  const projects = [{ name: 'general', fullPath: '/fixture/general' }] as Project[];
  render(<DesktopCompanion scope="local" names={{}} projects={projects} indicators={{ ...store, ...store.getSnapshot() }} />);
  expect(submit!('before handshake', 'local')).toBe(false);
  act(() => receive(snapshot));
  expect(submit!('background', 'local')).toBe(true);
  expect(sent).toEqual([expect.objectContaining({ type: 'pilotdeck-command', command: 'background' })]);
  act(() => receive({ ...snapshot, scope: '8' }));
  expect(submit!('wrong profile', 'local')).toBe(false);
  expect(sendMessage).not.toHaveBeenCalled();
});

it('prioritizes live decisions, deduplicates waiting/unread/processing and drops resolved prompts', () => {
  const store = createSessionIndicatorStore('test', undefined);
  store.receive({ type: 'session-activity-snapshot', activities: [
    { sessionId: 'a', processing: true, waitingFor: 'approval', attentionId: 'approval:1' },
    { sessionId: 'b', processing: false, attentionId: 'r2' },
    { sessionId: 'c', processing: true },
    { sessionId: 'd', processing: false, attentionId: 'error:r3' },
    { sessionId: 'e', processing: false, attentionId: 'question:old' },
  ] });
  const tasks = () => companionTasks({ ...store.getSnapshot(), unreadRun: store.unreadRun }, { a: 'Test' });
  expect(tasks().map(t => t.status)).toEqual(['approval', 'error', 'completed', 'running']);
  store.markRead('a');
  expect(tasks()[0]).toEqual({ sessionId: 'a', title: 'Test', status: 'approval' });
  store.receive({ type: 'session-activity', activity: { sessionId: 'a', processing: true, waitingFor: null } });
  store.markRead('d');
  expect(tasks().map(t => t.status)).toEqual(['completed', 'running', 'running']);
});

it('marks only displayed results in the current profile and keeps new replies and decisions unread', () => {
  const storage = window.localStorage;
  const key = 'test-pico-results';
  storage.removeItem(key);
  const store = createSessionIndicatorStore(key, storage);
  const initial = [
    { sessionId: 'done', attentionId: 'r1' },
    { sessionId: 'failed', attentionId: 'error:r2' },
    { sessionId: 'newer', attentionId: 'old' },
    { sessionId: 'again', attentionId: 'previous' },
    { sessionId: 'wait', processing: true, waitingFor: 'approval', attentionId: 'approval:a' },
    { sessionId: 'ask', processing: true, waitingFor: 'question', attentionId: 'question:b' },
  ];
  const snapshot = { type: 'session-activity-snapshot', companionProgress: true, activities: initial };
  store.receive(snapshot);
  let read!: (results: CompanionRead[], scope: string) => void;
  const stop = vi.fn();
  window.pilotdeckDesktop = {
    onCompanionRead: (listener: typeof read) => { read = listener; return stop; },
  } as unknown as Window['pilotdeckDesktop'];
  const indicators = { ...store, ...store.getSnapshot() };
  const { unmount } = render(<DesktopCompanion scope="owner" indicators={indicators} names={{}} projects={[]} />);
  const results = companionTasks(indicators, {}).flatMap(({ sessionId, unreadId }) => unreadId ? [{ sessionId, unreadId }] : []);
  expect(results).toHaveLength(4);
  store.receive({ type: 'session-activity', activity: { sessionId: 'again', processing: true } });
  store.receive({ type: 'session-activity', activity: { sessionId: 'newer', attentionId: 'new' } });
  const changed = vi.fn();
  store.subscribe(changed);
  read(results, 'other');
  expect(changed).not.toHaveBeenCalled();
  read(results, 'owner');
  read(results, 'owner');
  expect(changed).toHaveBeenCalledTimes(1);
  expect(store.unreadRun('newer')).toBe('new');
  const restored = createSessionIndicatorStore(key, storage);
  restored.receive({ ...snapshot, activities: initial.slice(0, 2) });
  expect([...restored.getSnapshot().unreadSessionIds]).toEqual(['newer', 'again', 'wait', 'ask']);
  unmount();
  expect(stop).toHaveBeenCalledOnce();
  storage.removeItem(key);
});

it('starts a fresh background chat only in General, isolates profiles and clears on logout', async () => {
  let submit: (text: string, scope: string) => boolean;
  const publish = vi.fn(async () => {});
  window.pilotdeckDesktop = {
    companionEnabled: async () => true, publishCompanion: publish,
    onCompanionSubmit: (callback: typeof submit) => { submit = callback; return () => {}; },
  } as unknown as Window['pilotdeckDesktop'];
  const store = createSessionIndicatorStore('test', undefined);
  store.receive({ type: 'session-activity-snapshot', companionProgress: true, scope: 'owner', activities: [] });
  const indicators = { ...store, ...store.getSnapshot() };
  const projects = [{ name: 'demo', fullPath: '/fixture/project' }, { name: 'general', fullPath: '/fixture/general' }] as Project[];
  const { unmount } = render(<DesktopCompanion scope="owner" names={{}} projects={projects} indicators={indicators} />);
  await waitFor(() => expect(publish).toHaveBeenCalledWith({ scope: 'owner', connected: true, tasks: [] }));
  expect(submit!('test', 'wrong')).toBe(false);
  expect(submit!('test', 'owner')).toBe(true);
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    command: 'test', background: true, type: 'pilotdeck-command',
    options: expect.objectContaining({ projectPath: '/fixture/general', permissionMode: 'default', modelSelection: { mode: 'auto' } }),
  }));
  unmount();
  expect(publish).toHaveBeenLastCalledWith(null);
});
