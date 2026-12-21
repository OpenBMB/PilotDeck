// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderView, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { createTestI18n } from '../../../i18n/testInstance';
import { FindShortcutProvider } from '../../../contexts/FindShortcutContext';
import AttachmentPreview from './subcomponents/AttachmentPreview';
import ImageLightbox from './subcomponents/ImageLightbox';
import ChatInterface from './ChatInterface';
import { REVIEW_RESTORED_EVENT } from '../../chat-review/ChatReviewContext';
import { useChatRealtimeHandlers } from '../hooks/useChatRealtimeHandlers';
import { api } from '../../../utils/api';

vi.mock('../utils/rasterizeAttachmentImage', () => ({ rasterizeAttachmentImage: vi.fn(async () => new Blob(['pixels'], { type: 'image/png' })) }));

const queueMocks = vi.hoisted(() => ({
  useSessionInputQueue: vi.fn(),
  useChatSessionState: vi.fn(),
  refreshFromServer: vi.fn(),
  handleAbortSession: vi.fn(),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

let i18n: Awaited<ReturnType<typeof createTestI18n>>;
beforeEach(async () => {
  i18n = await createTestI18n();
  queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ commands: [] })));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

function render(element: React.ReactElement) {
  return renderView(element, { wrapper: ({ children }) => (
    <I18nextProvider i18n={i18n}><FindShortcutProvider activeScope="chat">{children}</FindShortcutProvider></I18nextProvider>
  ) });
}

vi.mock('../../../contexts/TasksSettingsContext', () => ({
  useTasksSettings: () => ({ tasksEnabled: false, isTaskMasterInstalled: false }),
}));

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));

vi.mock('../../../contexts/WebSocketContext', () => ({
  useWebSocket: () => ({ subscribe: vi.fn(() => vi.fn()) }),
}));

vi.mock('../../../stores/useSessionStore', () => ({
  useSessionStore: () => ({ refreshFromServer: queueMocks.refreshFromServer, has: (id: string) => id === 'session-a' }),
}));

vi.mock('../../../hooks/useSessionWatch', () => ({ useSessionWatch: vi.fn() }));
vi.mock('../hooks/useChatRealtimeHandlers', () => ({ useChatRealtimeHandlers: vi.fn() }));

vi.mock('../hooks/useChatProviderState', () => ({
  useChatProviderState: () => ({
    model: 'openai/gpt-test',
    modelCatalog: [],
    modelSelection: { mode: 'auto' },
    setModelSelection: vi.fn(async () => undefined),
    isModelCatalogLoading: false,
    isModelSelectionReady: true,
    isPermissionModeReady: true,
    permissionModeError: null,
    reloadPermissionMode: vi.fn(),
    modelCatalogError: null,
    thinkingModelContext: null,
    permissionMode: 'default',
    setPermissionMode: vi.fn(),
    pendingPermissionRequests: [],
    setPendingPermissionRequests: vi.fn(),
  }),
}));

vi.mock('../hooks/useChatSessionState', () => ({
  useChatSessionState: queueMocks.useChatSessionState,
}));

vi.mock('../hooks/useSessionInputQueue', () => ({
  useSessionInputQueue: queueMocks.useSessionInputQueue,
}));

vi.mock(import('../hooks/useChatComposerState'), async original => {
  const actual = await original();
  return {
    ...actual,
    useChatComposerState: options => ({
      ...actual.useChatComposerState(options),
      handleAbortSession: queueMocks.handleAbortSession,
    }),
  };
});

const createChatSessionState = (overrides: Record<string, unknown> = {}) => ({
  chatMessages: [], activityMessages: [], addMessage: vi.fn(), clearMessages: vi.fn(),
  rewindMessages: vi.fn(), isLoading: true, setIsLoading: vi.fn(), sessionRuntimeState: null,
  setSessionRuntimeState: vi.fn(), activeRunId: 'run-active', setActiveRunId: vi.fn(),
  currentSessionId: 'web:s_queue', setCurrentSessionId: vi.fn(), isLoadingSessionMessages: false,
  sessionLoadError: null, isLoadingMoreMessages: false, hasMoreMessages: false, totalMessages: 0,
  retrySessionMessages: vi.fn(), refreshSessionMessages: vi.fn().mockResolvedValue({ status: 'stale' }),
  canAbortSession: true, setCanAbortSession: vi.fn(), isAborting: false, setIsAborting: vi.fn(),
  setIsUserScrolledUp: vi.fn(), tokenBudget: null, setTokenBudget: vi.fn(), visibleMessageCount: 0,
  visibleMessages: [], loadEarlierMessages: vi.fn(), loadAllMessages: vi.fn(), allMessagesLoaded: true,
  isLoadingAllMessages: false, claudeStatus: null, pilotDeckStatus: null, setClaudeStatus: vi.fn(),
  setPilotDeckStatus: vi.fn(), createDiff: vi.fn(), scrollContainerRef: { current: null },
  scrollToBottom: vi.fn(), scheduleScrollToBottom: vi.fn(), handleScroll: vi.fn(),
  ...overrides,
});

const emptyQueue = () => ({
  queueState: { sessionId: null, revision: 0, paused: false, items: [] },
  enqueue: vi.fn(), remove: vi.fn(), moveToFront: vi.fn(), steer: vi.fn(), resume: vi.fn(),
});

describe('ChatInterface queue integration', () => {
  it.each(['ctrlKey', 'metaKey'])('respects the send preference and IME composition with %s', async modifier => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState());
    const queue = emptyQueue();
    queue.enqueue.mockResolvedValue({ ok: true });
    queueMocks.useSessionInputQueue.mockReturnValue(queue);
    const props = {
      selectedProject: { name: 'fixture', displayName: 'fixture', fullPath: '/fixture' },
      selectedSession: { id: 'web:s_queue', provider: 'pilotdeck' as const },
      ws: null, sendMessage: vi.fn(),
    };
    const view = render(<ChatInterface {...props} sendByCtrlEnter />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Message draft' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter', [modifier]: true, shiftKey: true });
    fireEvent.keyDown(input, { key: 'Enter', [modifier]: true, isComposing: true });
    expect(queue.enqueue).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter', [modifier]: true });
    await waitFor(() => expect(queue.enqueue).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(input).toHaveProperty('value', ''));
    view.rerender(<ChatInterface {...props} sendByCtrlEnter={false} />);
    fireEvent.change(input, { target: { value: 'Next draft' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(queue.enqueue).toHaveBeenCalledTimes(2));
  });

  it('uses the same composer and queue for a task, with task events and event-driven history', () => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({ isLoading: false, currentSessionId: 'cron:task' }));
    const props = {
      selectedProject: { name: 'fixture', displayName: 'fixture', fullPath: '/fixture' },
      selectedSession: { id: 'cron:task', provider: 'pilotdeck' as const },
      ws: null, sendMessage: vi.fn(), sessionScope: 'task' as const,
    };
    const view = render(<ChatInterface {...props} emptyState={<p>Waiting for the first run</p>} />);
    expect(queueMocks.useChatSessionState).toHaveBeenCalledWith(expect.objectContaining({ eventDriven: true }));
    expect(useChatRealtimeHandlers).toHaveBeenCalledWith(expect.objectContaining({ sessionScope: 'task' }));
    expect(queueMocks.useSessionInputQueue).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 'cron:task', projectPath: '/fixture' }));
    expect(screen.getByRole('textbox')).toBeTruthy();
    expect(screen.getByText('Waiting for the first run')).toBeTruthy();
    const messages = [{ id: 'task-input', entryId: 'task-entry', type: 'user', content: 'Scheduled input', timestamp: new Date().toISOString() }];
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({
      currentSessionId: 'cron:task', isLoading: false, chatMessages: messages, visibleMessages: messages,
      visibleMessageCount: 1, totalMessages: 1,
    }));
    view.rerender(<ChatInterface {...props} />);
    expect(screen.getByText('Scheduled input')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Fork from here|Edit message/ })).toBeNull();
  });
  it('routes history Retry to the scoped history loader', async () => {
    const state = createChatSessionState({ isLoading: false, sessionLoadError: 'History unavailable' });
    queueMocks.useChatSessionState.mockReturnValue(state);
    render(<ChatInterface {...({ selectedProject: { name: 'fixture', fullPath: '/fixture' },
      selectedSession: { id: 'web:s_queue' }, ws: null, sendMessage: vi.fn(),
    } as any)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(state.retrySessionMessages).toHaveBeenCalledTimes(1);
    expect(state.refreshSessionMessages).not.toHaveBeenCalled();
  });
  it('refreshes the cached restored session if the reader switches projects before the restore finishes', async () => {
    const state = createChatSessionState({ isLoading: false });
    queueMocks.useChatSessionState.mockReturnValue(state);
    const props = { selectedProject: { name: 'first', fullPath: '/first', displayName: 'First' }, selectedSession: { id: 'session-a' },
      ws: null, sendMessage: vi.fn() };
    const view = render(<ChatInterface {...props} />);
    view.rerender(<ChatInterface {...props} selectedProject={{ name: 'second', fullPath: '/second', displayName: 'Second' }}
      selectedSession={{ id: 'session-b' }} />);
    const detail = { sessionId: 'session-a', projectName: 'first', projectPath: '/first' };
    act(() => { window.dispatchEvent(new CustomEvent(REVIEW_RESTORED_EVENT, { detail: { ...detail, mode: 'files' } })); });
    expect(queueMocks.refreshFromServer).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new CustomEvent(REVIEW_RESTORED_EVENT, { detail: { ...detail, mode: 'both' } })); });
    expect(state.refreshSessionMessages).not.toHaveBeenCalled();
    expect(queueMocks.refreshFromServer).toHaveBeenCalledWith('session-a', {
      afterRestore: true, projectName: 'first', projectPath: '/first',
    });
  });
  it('opens a completed fork without waiting for a stalled sidebar refresh', async () => {
    const messages = [{ id: 'm1', entryId: 'entry', type: 'user', content: 'Continue drawing', timestamp: new Date().toISOString() }];
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({
      isLoading: false, chatMessages: messages, visibleMessages: messages, visibleMessageCount: 1, totalMessages: 1,
    }));
    const refresh = vi.fn(() => new Promise<void>(() => {}));
    vi.stubGlobal('refreshProjects', refresh);
    const fork = vi.spyOn(api, 'forkSession').mockResolvedValue({ ok: true, json: async () => ({ newSessionId: 'web:fork', prefillText: 'Continue drawing' }) } as Response);
    const navigate = vi.fn();
    try {
      render(<ChatInterface {...({ selectedProject: { name: 'PilotDeck', fullPath: '/workspace/PilotDeck' },
        selectedSession: { id: 'web:s_queue' }, ws: { readyState: WebSocket.OPEN }, sendMessage: vi.fn(), onNavigateToSession: navigate,
      } as any)} />);
      expect(screen.getByRole('button', { name: 'Edit message' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Fork from here/ }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('web:fork'));
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: /Fork from here/ })).toHaveProperty('disabled', false);
    } finally { fork.mockRestore(); }
  });
  it('allows another Stop after the server loses its Gateway connection', () => {
    const state = createChatSessionState();
    queueMocks.useChatSessionState.mockReturnValue(state);
    render(<ChatInterface {...({ selectedProject: { name: 'fixture', fullPath: '/fixture' },
      selectedSession: { id: 'web:s_queue' }, ws: { readyState: WebSocket.OPEN }, sendMessage: vi.fn() } as any)} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    fireEvent.click(screen.getByTitle('Stop'));
    expect(screen.getByTitle('Stopping...')).toHaveProperty('disabled', true);
    act(() => vi.mocked(useChatRealtimeHandlers).mock.calls.at(-1)![0].onAbortFailed!());
    expect(state.setCanAbortSession).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByTitle('Stop'));
    expect(queueMocks.handleAbortSession).toHaveBeenCalledTimes(2);
  });

  it('keeps Stop pending while the turn drains and does not send duplicate stops', async () => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState());
    const chat = () => <ChatInterface {...({ selectedProject: { name: 'PilotDeck', fullPath: '/workspace/PilotDeck' },
      selectedSession: { id: 'web:s_queue' }, ws: { readyState: WebSocket.OPEN }, sendMessage: vi.fn() } as any)} />;
    const view = render(chat());
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    fireEvent.click(screen.getByTitle('Stop'));
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({ canAbortSession: false }));
    view.rerender(chat());
    expect(screen.getByTitle('Stopping...')).toHaveProperty('disabled', true);
    expect(await screen.findByText('Waiting for stop confirmation…', {}, { timeout: 2500 })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(queueMocks.handleAbortSession).toHaveBeenCalledTimes(1);
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({ isLoading: false, activeRunId: null }));
    view.rerender(chat());
    expect(screen.queryByText('Waiting for stop confirmation…')).toBeNull();
  });

  it.each(['draft', 'sent'])('closes the %s preview with Escape without stopping the active reply', (kind) => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState());
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL() { return 'blob:preview'; }
      static revokeObjectURL() {}
    });
    const file = new File(['image'], 'image.png', { type: 'image/png' });
    const close = vi.fn();
    function Harness() {
      const [open, setOpen] = useState(true);
      const onClose = () => { close(); setOpen(false); };
      return <>
        <ChatInterface {...({
          selectedProject: { name: 'PilotDeck', fullPath: '/workspace/PilotDeck' },
          selectedSession: { id: 'web:s_queue' }, ws: { readyState: WebSocket.OPEN },
          sendMessage: vi.fn(), processingSessions: new Set(['web:s_queue']),
        } as any)} />
        {open && (kind === 'draft'
          ? <AttachmentPreview files={[file]} initialFile={file} onClose={onClose} />
          : <ImageLightbox images={[{ data: 'data:image/png;base64,YQ==', name: file.name }]} onClose={onClose} />)}
      </>;
    }
    const view = render(<Harness />);
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(queueMocks.handleAbortSession).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape', repeat: true });
    expect(queueMocks.handleAbortSession).not.toHaveBeenCalled();
    // The next Escape outside the closed dialog must still stop generation.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(queueMocks.handleAbortSession).toHaveBeenCalledTimes(1);
    view.unmount();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(queueMocks.handleAbortSession).toHaveBeenCalledTimes(1);
  });
  it('connects the selected session queue and mounts the full queue tray', () => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState());
    queueMocks.useSessionInputQueue.mockReturnValue({
      queueState: {
        sessionId: 'web:s_queue',
        revision: 3,
        paused: false,
        items: [{
          id: 'queued-1',
          displayText: 'Keep the main queue',
          createdAt: new Date().toISOString(),
          status: 'queued',
        }],
      },
      enqueue: vi.fn(), remove: vi.fn(), moveToFront: vi.fn(), steer: vi.fn(), resume: vi.fn(),
    });

    render(<ChatInterface {...({
      selectedProject: { name: 'PilotDeck', path: '/workspace/PilotDeck', fullPath: '/workspace/PilotDeck' },
      selectedSession: { id: 'web:s_queue' },
      ws: { readyState: WebSocket.OPEN },
      sendMessage: vi.fn(),
      processingSessions: new Set(['web:s_queue']),
    } as any)} />);

    expect(queueMocks.useSessionInputQueue).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: 'web:s_queue',
      projectPath: '/workspace/PilotDeck',
    }));
    expect(screen.getByRole('region', { name: 'Queued messages' })).toBeTruthy();
    expect(screen.getByText('Keep the main queue')).toBeTruthy();
  });

  it.each(['runId', 'turnId'] as const)('hides a dispatching provisional row after its %s transcript echo arrives', (identityKey) => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState());
    queueMocks.useSessionInputQueue.mockReturnValue({
      queueState: {
        sessionId: 'web:s_queue',
        revision: 4,
        paused: false,
        items: [{
          id: 'queued-1',
          displayText: 'Review report.pdf',
          createdAt: new Date().toISOString(),
          status: 'dispatching',
          attachmentCount: 1,
        }],
      },
      enqueue: vi.fn(), remove: vi.fn(), moveToFront: vi.fn(), steer: vi.fn(), resume: vi.fn(),
    });

    const props = {
      selectedProject: {
        name: 'PilotDeck',
        displayName: 'PilotDeck',
        path: '/workspace/PilotDeck',
        fullPath: '/workspace/PilotDeck',
      },
      selectedSession: { id: 'web:s_queue' },
      ws: null,
      sendMessage: vi.fn(() => true),
      processingSessions: new Set(['web:s_queue']),
    } as React.ComponentProps<typeof ChatInterface>;
    const view = render(<ChatInterface {...props} />);

    expect(screen.getByText('Review report.pdf').closest('[data-sending-input]')?.getAttribute('data-sending-input')).toBe('queued-1');
    const echoedMessages = [{
      type: 'user',
      id: 'echo-1', [identityKey]: 'queued-1',
      content: 'Review report.pdf',
      timestamp: new Date().toISOString(),
    }];
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({
      chatMessages: echoedMessages,
      visibleMessages: echoedMessages, visibleMessageCount: 1, totalMessages: 1,
    }));
    // A parent update rerenders the memoized surface; the queue snapshot stays unchanged.
    view.rerender(<ChatInterface {...props} processingSessions={new Set(['web:s_queue'])} />);
    expect(view.container.querySelector('[data-sending-input]')).toBeNull();
    expect(screen.getAllByText('Review report.pdf')).toHaveLength(1);
  });

  it.each([
    { kind: 'bound workspace', selectedProject: null,
      workspaceBinding: { name: 'pilotdeck', displayName: 'PilotDeck', fullPath: '/workspace/PilotDeck' },
      greeting: 'What do you want us to build in PilotDeck?' },
    { kind: 'general conversation',
      selectedProject: { name: 'general', displayName: 'general', fullPath: '/workspace/general' },
      workspaceBinding: undefined, greeting: "What's on the plan today?" },
  ])('uses the current greeting for a $kind', ({ selectedProject, workspaceBinding, greeting }) => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({ isLoading: false, currentSessionId: null }));
    render(<ChatInterface selectedProject={selectedProject} workspaceBinding={workspaceBinding}
      selectedSession={null} projects={[]} ws={null} sendMessage={vi.fn()} />);
    expect(screen.getByRole('heading', { name: greeting })).toBeTruthy();
  });
});
