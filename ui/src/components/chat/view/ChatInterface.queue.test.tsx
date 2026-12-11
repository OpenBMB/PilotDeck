// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  messagesPane: vi.fn(),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string; project?: string }) => {
      if (key === 'welcome.greetingWithProject') {
        return `What do you want us to build in ${options?.project}?`;
      }
      return options?.defaultValue || key;
    },
  }),
}));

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

vi.mock('../hooks/useChatComposerState', () => ({
  useChatComposerState: () => ({
    input: '', setInput: vi.fn(), textareaRef: { current: null }, inputHighlightRef: { current: null },
    isTextareaExpanded: false, thinkingMode: 'default', slashCommandsCount: 0, filteredCommands: [],
    frequentCommands: [], commandQuery: '', showCommandMenu: false, selectedCommandIndex: 0,
    resetCommandMenuState: vi.fn(), dismissCommandMenu: vi.fn(), handleCommandSelect: vi.fn(),
    handleToggleCommandMenu: vi.fn(), showFileDropdown: false, fileMentionQuery: '', filteredFiles: [],
    selectedFileIndex: 0, isLoadingFiles: false, fileListError: null, hasMoreFiles: false,
    loadMoreFiles: vi.fn(), selectedFileMentions: [], removeFileMention: vi.fn(), selectedSkills: [],
    selectSkill: vi.fn(), removeSkill: vi.fn(), selectedCommands: [], removeSelectedCommand: vi.fn(),
    renderInputWithMentions: () => null, selectFile: vi.fn(), attachedImages: [], removeAttachedImage: vi.fn(),
    retryAttachmentUpload: vi.fn(), documentReferences: [], removeDocumentReference: vi.fn(),
    uploadingImages: new Map(), imageErrors: new Map(), getRootProps: () => ({}), getInputProps: () => ({}),
    isDragActive: false, openImagePicker: vi.fn(), addAttachmentFiles: vi.fn(), handleSubmit: vi.fn(),
    handleInputChange: vi.fn(), insertAtCursor: vi.fn(), handleKeyDown: vi.fn(), handlePaste: vi.fn(),
    handleTextareaClick: vi.fn(), handleTextareaInput: vi.fn(), syncInputOverlayScroll: vi.fn(),
    handleAbortSession: queueMocks.handleAbortSession, handlePermissionDecision: vi.fn(), handleGrantToolPermission: vi.fn(),
    handleGrantSessionToolPermission: vi.fn(), handleInputFocusChange: vi.fn(),
  }),
}));

vi.mock('./MessagesPane', () => ({ default: (props: unknown) => { queueMocks.messagesPane(props); return <div data-testid="messages-pane" />; } }));
vi.mock('./Composer', () => ({
  default: ({ queueTray }: { queueTray?: React.ReactNode }) => (
    <div data-testid="composer">{queueTray}</div>
  ),
}));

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
  it('uses the same composer and queue for a task, with task events and event-driven history', () => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({ isLoading: false, currentSessionId: 'cron:task' }));
    queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());
    const empty = <p>Waiting for the first run</p>;
    render(<ChatInterface selectedProject={{ name: 'fixture', displayName: 'fixture', fullPath: '/fixture' }}
      selectedSession={{ id: 'cron:task', provider: 'pilotdeck' }} sessionScope="task" emptyState={empty} ws={null} sendMessage={vi.fn()} />);
    expect(queueMocks.useChatSessionState).toHaveBeenCalledWith(expect.objectContaining({ eventDriven: true }));
    expect(useChatRealtimeHandlers).toHaveBeenCalledWith(expect.objectContaining({ sessionScope: 'task' }));
    expect(queueMocks.useSessionInputQueue).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 'cron:task', projectPath: '/fixture' }));
    expect(screen.getByTestId('composer')).toBeTruthy();
    expect(queueMocks.messagesPane.mock.calls.at(-1)![0]).toMatchObject({ emptyState: empty, onFork: undefined, onRegenerate: undefined });
  });
  it('routes history Retry to the scoped history loader', async () => {
    const state = createChatSessionState({ isLoading: false, sessionLoadError: 'History unavailable' });
    queueMocks.useChatSessionState.mockReturnValue(state);
    queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());
    render(<ChatInterface {...({ selectedProject: { name: 'fixture', fullPath: '/fixture' },
      selectedSession: { id: 'web:s_queue' }, ws: null, sendMessage: vi.fn(),
    } as any)} />);
    await act(async () => { await queueMocks.messagesPane.mock.calls.at(-1)![0].onRetrySessionLoad(); });
    expect(state.retrySessionMessages).toHaveBeenCalledTimes(1);
    expect(state.refreshSessionMessages).not.toHaveBeenCalled();
  });
  it('refreshes the cached restored session if the reader switches projects before the restore finishes', async () => {
    const state = createChatSessionState({ isLoading: false });
    queueMocks.useChatSessionState.mockReturnValue(state);
    queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());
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
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({ isLoading: false }));
    queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());
    const refresh = vi.fn(() => new Promise<void>(() => {}));
    vi.stubGlobal('refreshProjects', refresh);
    const fork = vi.spyOn(api, 'forkSession').mockResolvedValue({ ok: true, json: async () => ({ newSessionId: 'web:fork', prefillText: 'Continue drawing' }) } as Response);
    const navigate = vi.fn();
    try {
      render(<ChatInterface {...({ selectedProject: { name: 'PilotDeck', fullPath: '/workspace/PilotDeck' },
        selectedSession: { id: 'web:s_queue' }, ws: { readyState: WebSocket.OPEN }, sendMessage: vi.fn(), onNavigateToSession: navigate,
      } as any)} />);
      await act(async () => { void queueMocks.messagesPane.mock.calls.at(-1)![0].onFork({ entryId: 'entry', type: 'user', content: 'Continue drawing' }); });
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('web:fork'));
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(queueMocks.messagesPane.mock.calls.at(-1)![0].forkDisabled).toBe(false);
    } finally { fork.mockRestore(); }
  });
  it.each(['draft', 'sent'])('closes the %s preview with Escape without stopping the active reply', (kind) => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState());
    queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());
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

    expect(queueMocks.messagesPane.mock.calls.at(-1)?.[0].sendingInputs).toEqual([
      expect.objectContaining({ id: 'queued-1' }),
    ]);
    const echoedMessages = [{
      type: 'user',
      [identityKey]: 'queued-1',
      content: 'Review report.pdf',
      timestamp: new Date().toISOString(),
    }];
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({
      chatMessages: echoedMessages,
      visibleMessages: echoedMessages,
    }));
    // A parent update rerenders the memoized surface; the queue snapshot stays unchanged.
    view.rerender(<ChatInterface {...props} processingSessions={new Set(['web:s_queue'])} />);
    expect(queueMocks.messagesPane.mock.calls.at(-1)?.[0].sendingInputs).toEqual([]);
  });

  it('uses the workspace binding in the welcome greeting', () => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({
      isLoading: false,
      currentSessionId: null,
    }));
    queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());

    render(<ChatInterface {...({
      selectedProject: null,
      selectedSession: null,
      workspaceBinding: {
        name: 'pilotdeck',
        displayName: 'PilotDeck',
        fullPath: '/workspace/PilotDeck',
      },
      projects: [],
      ws: null,
      sendMessage: vi.fn(),
    } as any)} />);

    expect(screen.getByRole('heading', {
      name: 'What do you want us to build in PilotDeck?',
    })).toBeTruthy();
  });

  it('keeps the generic greeting for a general conversation', () => {
    queueMocks.useChatSessionState.mockReturnValue(createChatSessionState({
      isLoading: false,
      currentSessionId: null,
    }));
    queueMocks.useSessionInputQueue.mockReturnValue(emptyQueue());

    render(<ChatInterface {...({
      selectedProject: {
        name: 'general',
        displayName: 'general',
        fullPath: '/workspace/general',
      },
      selectedSession: null,
      projects: [],
      ws: null,
      sendMessage: vi.fn(),
    } as any)} />);

    expect(screen.getByRole('heading', { name: "What's on the plan today?" })).toBeTruthy();
  });
});
