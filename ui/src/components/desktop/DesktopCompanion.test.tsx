// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Project } from '../../types/app';
import { createSessionIndicatorStore } from '../app-shell/useSessionIndicators';
import DesktopCompanion from './DesktopCompanion';
import { companionTasks } from './useCompanionEnabled';

const { sendMessage } = vi.hoisted(() => ({ sendMessage: vi.fn(() => true) }));
vi.mock('../../contexts/WebSocketContext', () => ({ useWebSocket: () => ({ isConnected: true, sendMessage }) }));
vi.mock('../chat/hooks/useChatModelSelection', () => ({
  useChatModelSelection: () => ({ isModelSelectionReady: true, modelSelection: { mode: 'auto' } }),
}));
vi.mock('../chat/hooks/useChatPermissionMode', () => ({
  useChatPermissionMode: () => ({ isPermissionModeReady: true, permissionMode: 'default' }),
}));

afterEach(() => { cleanup(); delete window.pilotdeckDesktop; vi.clearAllMocks(); });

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

it('starts a fresh background chat only in General, isolates profiles and clears on logout', async () => {
  let submit: (text: string, scope: string) => boolean;
  const publish = vi.fn(async () => {});
  window.pilotdeckDesktop = {
    companionEnabled: async () => true, publishCompanion: publish,
    onCompanionSubmit: (callback: typeof submit) => { submit = callback; return () => {}; },
  } as unknown as Window['pilotdeckDesktop'];
  const store = createSessionIndicatorStore('test', undefined);
  const indicators = { ...store.getSnapshot(), unreadRun: store.unreadRun, progressStore: store.progressStore };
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
