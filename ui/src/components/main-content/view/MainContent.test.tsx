// @vitest-environment jsdom
import type { ComponentProps, ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppTab, Project } from '../../../types/app';
import MainContentView from './MainContent';
import { useWorkspaceUpload } from '../../file-tree/hooks/useWorkspaceUpload';
import AppShell from '../../app-shell/AppShell';
import { MemoryRouter, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  handleFileOpen: vi.fn(),
  onMisroutedFileUrlHandled: vi.fn(),
  getFiles: vi.fn(),
  readFile: vi.fn(),
  upload: vi.fn(),
  check: vi.fn(),
  subscribe: vi.fn(() => () => {}),
}));

vi.mock('../../../utils/api', () => ({
  authenticatedFetch: async () => Response.json({ branch: 'main', repositoryRoot: '/workspace', hasCommits: true, entries: [] }),
  api: {
    getFiles: mocks.getFiles,
    readFile: mocks.readFile,
    uploadLimits: async () => ({ ok: true, json: async () => ({ maxFiles: 500, maxFileBytes: 1024 ** 3, maxTaskBytes: 2 * 1024 ** 3 }) }),
    checkWorkspaceUpload: mocks.check,
    uploadFiles: mocks.upload,
    alwaysOnDashboardEvents: async () => ({ ok: true, json: async () => ({ events: [] }) }),
  },
}));

vi.mock('../../auth/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'test' } }) }));
vi.mock('../../../contexts/WebSocketContext', () => ({ useWebSocket: () => ({ subscribe: mocks.subscribe, isConnected: false }) }));
vi.mock('../../../hooks/useDeviceSettings', () => ({ useDeviceSettings: () => ({ isMobile: false }) }));
vi.mock('../../../hooks/useSessionProtection', () => ({ useSessionProtection: () => ({ activeSessions: new Set(), processingSessions: new Set() }) }));
vi.mock('../../app-shell/useSessionIndicators', async () => {
  const { createContext } = await import('react');
  return { SessionViewReadyContext: createContext(null), useSessionIndicators: () => ({ processingSessions: new Set(), unreadSessionIds: new Set() }) };
});
vi.mock('../../../hooks/useProjectsState', async () => {
  const { useState } = await import('react');
  return { useProjectsState: () => {
    const [activeTab, setActiveTab] = useState('files');
    const [selectedProject, setSelectedProject] = useState(project);
    return {
      selectedProject, setSelectedProject, selectedSession: null, activeTab, setActiveTab,
      sidebarSharedProps: { projects: [project] },
      setSidebarOpen: vi.fn(), refreshProjectsSilently: vi.fn(),
    };
  } };
});
vi.mock('../../app-shell/Sidebar', () => ({ default: ({ onSelectTab }: { onSelectTab: (tab: AppTab) => void }) => (
  <nav>
    <button onClick={() => onSelectTab('skills')}>Go to skills</button>
    <button onClick={() => onSelectTab('cron')}>Go to scheduled tasks</button>
    <button onClick={() => onSelectTab('files')}>Back to workspace</button>
  </nav>
) }));
vi.mock('../../ui/ConnectionBanner', () => ({ ConnectionBanner: () => null }));
vi.mock('../../settings/Settings', () => ({ default: () => null }));
vi.mock('../../onboarding/view/subcomponents/CreateWorkspaceModal', () => ({ default: () => null }));
vi.mock('../../skills/view/SkillsPanel', () => ({ default: () => <div data-testid="skills-page" /> }));
vi.mock('../../cron/view/CronPanel', () => ({ default: () => <div data-testid="cron-page" /> }));

vi.mock('../../../contexts/TaskMasterContext', () => ({
  useTaskMaster: () => ({
    currentProject: { name: 'pilotdeck' },
    setCurrentProject: vi.fn(),
  }),
}));

vi.mock('../../../contexts/TasksSettingsContext', () => ({
  useTasksSettings: () => ({
    tasksEnabled: false,
    isTaskMasterInstalled: false,
    isTaskMasterReady: false,
  }),
}));

vi.mock('../../../hooks/useUiPreferences', () => ({
  useUiPreferences: () => ({
    preferences: {
      autoExpandTools: false,
      showThinking: false,
      inlineThinking: false,
      autoScrollToBottom: true,
      sendByCtrlEnter: false,
    },
  }),
}));

vi.mock('../../code-editor/hooks/useEditorSidebar', () => ({
  useEditorSidebar: () => ({
    editorTabs: [{
      id: 'editor-tab-0',
      fileStack: [{
        name: 'report.pdf',
        path: '/workspace/PilotDeck/report.pdf',
        projectName: 'pilotdeck',
        diffInfo: null,
      }],
      dirty: false,
    }],
    activeEditorTabId: 'editor-tab-0',
    activeFilePath: '/workspace/PilotDeck/report.pdf',
    editingFile: {
      name: 'report.pdf',
      path: '/workspace/PilotDeck/report.pdf',
      projectName: 'pilotdeck',
      diffInfo: null,
    },
    editorWidth: 600,
    editorExpanded: false,
    hasManualWidth: false,
    resizeHandleRef: { current: null },
    handleFileOpen: mocks.handleFileOpen,
    handlePreviewFileOpen: vi.fn(),
    handleFileGoBack: vi.fn(),
    handleTabSelect: vi.fn(),
    handleTabClose: vi.fn(),
    handleTabDirtyChange: vi.fn(),
    handleFileRename: vi.fn(),
    handleFileDelete: vi.fn(),
    handleToggleEditorExpand: vi.fn(),
    handleResizeStart: vi.fn(),
  }),
}));

vi.mock('../../code-editor/view/EditorSidebar', async () => {
  const { useCodeEditorDocument } = await import('../../code-editor/hooks/useCodeEditorDocument');
  return {
    default: function TestEditor({ isVisible = true }: { isVisible?: boolean }) {
      const doc = useCodeEditorDocument({ file: { name: 'draft.txt', path: 'draft.txt', projectName: 'pilotdeck' } });
      return <textarea aria-label="File buffer" data-active={isVisible} data-dirty={doc.isDirty}
        value={doc.content} onChange={event => doc.setContent(event.target.value)} />;
    },
  };
});

vi.mock('../../chat/view/ChatInterface', () => ({
  default: ({ onFileOpen }: { onFileOpen: (filePath: string) => void }) => (
    <button type="button" onClick={() => onFileOpen('/workspace/PilotDeck/generated.pptx')}>
      Open workspace file
    </button>
  ),
}));

vi.mock('../../plugins/view/PluginTabContent', () => ({
  default: () => null,
}));

vi.mock('./ErrorBoundary', () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));

class ResizeObserverMock {
  observe() {}

  disconnect() {}
}

const project: Project = {
  name: 'pilotdeck',
  displayName: 'PilotDeck',
  fullPath: '/workspace/PilotDeck',
};

// Standalone layout tests use a persistent owner, as AppShell does in the app.
function MainContent(props: Omit<ComponentProps<typeof MainContentView>, 'workspaceUpload'>) {
  const workspaceUpload = useWorkspaceUpload(props.selectedProject?.name);
  return <MainContentView {...props} workspaceUpload={workspaceUpload} />;
}

function propsFor(activeTab: AppTab, setActiveTab = vi.fn()) {
  return {
    projects: [project],
    selectedProject: project,
    selectedSession: null,
    activeTab,
    setActiveTab,
    ws: null,
    sendMessage: vi.fn(),
    isMobile: false,
    onMenuClick: vi.fn(),
    isLoading: false,
    onInputFocusChange: vi.fn(),
    onSessionActive: vi.fn(),
    onSessionInactive: vi.fn(),
    onSessionProcessing: vi.fn(),
    onSessionNotProcessing: vi.fn(),
    processingSessions: new Set<string>(),
    unreadSessionIds: new Set<string>(),
    onReplaceTemporarySession: vi.fn(),
    onNavigateToSession: vi.fn(),
    onStartNewSession: vi.fn(),
    onShowSettings: vi.fn(),
    externalMessageUpdate: 0,
  } as unknown as ComponentProps<typeof MainContent>;
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverMock);
  localStorage.clear();
  mocks.handleFileOpen.mockReset();
  mocks.onMisroutedFileUrlHandled.mockReset();
  mocks.getFiles.mockReset().mockResolvedValue({ ok: true, json: async () => [] });
  mocks.readFile.mockReset().mockImplementation(async () => Response.json({ content: 'On disk', hash: 'version-1' }));
  mocks.upload.mockReset();
  mocks.check.mockReset().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
});

function RouteLocation() {
  return <div data-testid="route-location">{useLocation().pathname}</div>;
}

describe('AppShell upload lifetime across dedicated routes', () => {
  async function openExplorer() {
    const toggle = await screen.findByRole('button', { name: /filesWorkbench\.fileDirectory|^Files$/ });
    if (toggle.getAttribute('aria-pressed') !== 'true') fireEvent.click(toggle);
  }

  async function startShellUpload(files = [new File(['upload contents'], 'large.txt')]) {
    const view = render(<MemoryRouter initialEntries={['/p/pilotdeck']}><AppShell /><RouteLocation /></MemoryRouter>);
    await openExplorer();
    await waitFor(() => expect(view.container.querySelector('input[type="file"]')).not.toBeNull());
    fireEvent.change(view.container.querySelector('input[type="file"]')!, { target: { files } });
    await waitFor(() => expect(mocks.check).toHaveBeenCalledOnce());
    return { ...view, files };
  }

  it.each([
    ['skills', 'skills-page', 'preparing'],
    ['skills', 'skills-page', 'uploading'],
    ['scheduled tasks', 'cron-page', 'preparing'],
    ['scheduled tasks', 'cron-page', 'uploading'],
  ])('keeps uploads alive on %s (%s) during %s', async (route, page, phase) => {
    let finishCheck!: (value: unknown) => void;
    let finishUpload!: (value: unknown) => void;
    if (phase === 'preparing') mocks.check.mockImplementation(() => new Promise(resolve => { finishCheck = resolve; }));
    mocks.upload.mockImplementation(() => new Promise(resolve => { finishUpload = resolve; }));
    const { files, container } = await startShellUpload();
    if (phase === 'uploading') await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    const signal = mocks.check.mock.calls[0][2];
    fireEvent.click(screen.getByRole('button', { name: `Go to ${route}` }));
    expect(await screen.findByTestId(page)).toBeTruthy();
    expect(screen.getByTestId('route-location').textContent).not.toBe('/p/pilotdeck');
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(signal.aborted).toBe(false);
    if (phase === 'preparing') await act(async () => finishCheck({ ok: true, json: async () => ({ success: true }) }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    act(() => mocks.upload.mock.calls[0][2].onProgress(45));
    fireEvent.click(screen.getByRole('button', { name: 'Back to workspace' }));
    await openExplorer();
    expect((await screen.findByRole('progressbar')).getAttribute('aria-valuenow')).toBe('45');
    expect(screen.getByTestId('route-location').textContent).toBe('/p/pilotdeck');
    await act(async () => finishUpload({ ok: true, body: { files: files.map(file => ({ name: file.name, size: file.size })), errors: [] } }));
    expect(screen.getByRole('status').textContent).toContain('fileTree.uploadStatus.completed');
  });

  it('preserves a failure and retry after visiting both dedicated routes', async () => {
    let fail!: (reason: unknown) => void;
    mocks.upload.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }))
      .mockImplementationOnce((_project, _form, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }));
    await startShellUpload();
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Go to skills' }));
    await screen.findByTestId('skills-page');
    await act(async () => fail(new Error('UPLOAD_NETWORK_ERROR')));
    fireEvent.click(screen.getByRole('button', { name: 'Go to scheduled tasks' }));
    await screen.findByTestId('cron-page');
    fireEvent.click(screen.getByRole('button', { name: 'Back to workspace' }));
    await openExplorer();
    fireEvent.click(await screen.findByRole('button', { name: 'fileTree.uploadStatus.retry' }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'fileTree.uploadStatus.cancel' }));
    await waitFor(() => expect(mocks.upload.mock.calls[1][2].signal.aborted).toBe(true));
  });

  it('shows saved and conflicted files separately when a collision happens after preflight', async () => {
    mocks.upload.mockImplementation(async (_project, form) => {
      const [saved] = form.getAll('files') as File[];
      return { ok: true, body: { files: [{ name: saved.name, size: saved.size }], errors: [{ name: 'b.txt', code: 'UPLOAD_FILE_EXISTS' }] } };
    });
    await startShellUpload([new File(['a'], 'a.txt'), new File(['b'], 'b.txt')]);
    expect(await screen.findByRole('status')).toHaveProperty('textContent', 'fileTree.uploadStatus.failed');
    expect(screen.getByRole('alert').textContent).toContain('fileTree.uploadStatus.partial');
    fireEvent.click(screen.getByText('fileTree.uploadStatus.details'));
    const rows = screen.getAllByRole('listitem');
    expect(rows.some(row => row.textContent === 'a.txtfileTree.uploadStatus.saved')).toBe(true);
    expect(rows.some(row => row.textContent === 'b.txtfileTree.uploadStatus.fileExists')).toBe(true);
    expect(screen.queryByRole('button', { name: 'fileTree.uploadStatus.retry' })).toBeNull();
  });
});

describe('workspace uploads across panel visibility changes', () => {
  async function startUpload() {
    const view = render(<MainContent {...propsFor('files')} />);
    const toggle = await screen.findByRole('button', { name: /filesWorkbench\.fileDirectory|^Files$/ });
    if (toggle.getAttribute('aria-pressed') !== 'true') fireEvent.click(toggle);
    await waitFor(() => expect(view.container.querySelector('input[type="file"]')).not.toBeNull());
    const file = new File(['upload contents'], 'large.txt');
    fireEvent.change(view.container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    return { ...view, file, toggle, options: mocks.upload.mock.calls[0][2] };
  }

  it.each(['chat', 'collapse'] as const)('continues uploading when hiding the explorer via %s', async (hide) => {
    let finish!: (value: unknown) => void;
    mocks.upload.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { rerender, file, toggle, options } = await startUpload();
    if (hide === 'chat') rerender(<MainContent {...propsFor('chat')} />);
    else fireEvent.click(toggle);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(options.signal.aborted).toBe(false);

    act(() => options.onProgress(45));
    if (hide === 'chat') {
      rerender(<MainContent {...propsFor('files')} />);
      fireEvent.click(screen.getByRole('button', { name: /filesWorkbench\.fileDirectory|^Files$/ }));
    } else fireEvent.click(toggle);
    expect(await screen.findByRole('progressbar')).toHaveProperty('ariaValueNow', '45');
    expect(mocks.upload).toHaveBeenCalledOnce();

    const readsBeforeSave = mocks.getFiles.mock.calls.length;
    await act(async () => finish({ ok: true, body: { files: [{ name: file.name, size: file.size }], errors: [] } }));
    expect(screen.getByRole('status').textContent).toContain('fileTree.uploadStatus.completed');
    await waitFor(() => expect(mocks.getFiles.mock.calls.length).toBeGreaterThan(readsBeforeSave));
  });

  it('shows completion and refreshed files when the upload finishes while the explorer is hidden', async () => {
    let finish!: (value: unknown) => void;
    mocks.upload.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { toggle, file, options } = await startUpload();
    fireEvent.click(toggle);
    expect(options.signal.aborted).toBe(false);
    mocks.getFiles.mockResolvedValue({ ok: true, json: async () => [{ name: file.name, path: `/workspace/PilotDeck/${file.name}`, type: 'file' }] });
    await act(async () => finish({ ok: true, body: { files: [{ name: file.name, size: file.size }], errors: [] } }));
    fireEvent.click(toggle);
    expect(await screen.findByRole('status')).toHaveProperty('textContent', 'fileTree.uploadStatus.completed');
    await waitFor(() => expect(screen.getAllByText(file.name).length).toBeGreaterThan(1));
  });

  it('keeps failures and retry available after reopening the explorer, and still supports explicit cancellation', async () => {
    let fail!: (reason: unknown) => void;
    mocks.upload.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }))
      .mockImplementationOnce((_project, _form, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }));
    const { toggle } = await startUpload();
    fireEvent.click(toggle);
    await act(async () => fail(new Error('UPLOAD_NETWORK_ERROR')));
    fireEvent.click(toggle);
    fireEvent.click(await screen.findByRole('button', { name: 'fileTree.uploadStatus.retry' }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'fileTree.uploadStatus.cancel' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('fileTree.uploadStatus.cancelled'));
    expect(mocks.upload.mock.calls[1][2].signal.aborted).toBe(true);
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('MainContent file workspace routing', () => {
  it('resizes along the visible vertical axis when a horizontal preference falls back to a narrow overlay', async () => {
    localStorage.setItem('pilotdeck:files-panel-layout', 'horizontal');
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, right: 900, top: 0, bottom: 900, width: 900, height: 900, toJSON() {} });
    try {
      render(<MainContent {...propsFor('files')} />);
      fireEvent.click(await screen.findByRole('button', { name: /filesWorkbench\.fileDirectory|^Files$/ }));
      const separator = await screen.findByRole('separator', { name: /filesWorkbench.resizeVerticalPanels|Resize upper and lower panels/ });
      fireEvent.mouseDown(separator, { clientX: 100, clientY: 450 });
      fireEvent.mouseMove(document, { clientX: 100, clientY: 540 });
      fireEvent.mouseUp(document);
      expect(separator.getAttribute('aria-valuenow')).toBe('60');
    } finally { rect.mockRestore(); }
  });

  it('uses switchable full-height panes in a short window and restores the split after resizing', async () => {
    let height = 500;
    const callbacks: Array<() => void> = [];
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { callbacks.push(callback); } observe() {} disconnect() {} });
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ x: 0, y: 0, left: 0, right: 1200, top: 0, bottom: height, width: 1200, height, toJSON() {} }));
    try {
      const { container } = render(<MainContent {...propsFor('files')} />);
      const files = await screen.findByRole('button', { name: /filesWorkbench\.fileDirectory|^Files$/ });
      const chat = screen.getByRole('button', { name: /filesWorkbench\.smartChat|Smart Chat/ });
      fireEvent.click(files);
      await waitFor(() => expect(container.querySelector('[data-files-dock-panel="explorer"]')).not.toBeNull());
      expect(files.getAttribute('aria-pressed')).toBe('true');
      expect(chat.getAttribute('aria-pressed')).toBe('false');
      expect(screen.queryByRole('separator', { name: /filesWorkbench.resizeVerticalPanels|Resize upper and lower panels/ })).toBeNull();
      fireEvent.click(chat);
      expect(container.querySelector('[data-files-dock-panel="explorer"]')).toBeNull();
      expect(chat.getAttribute('aria-pressed')).toBe('true');
      height = 900;
      act(() => callbacks.forEach(callback => callback()));
      await waitFor(() => expect(container.querySelector('[data-files-dock-panel="explorer"]')).not.toBeNull());
      expect(screen.getByRole('separator', { name: /filesWorkbench.resizeVerticalPanels|Resize upper and lower panels/ })).toBeTruthy();
    } finally { rect.mockRestore(); }
  });

  it.each([false, true])('keeps the unsaved file buffer across Files → Chat → Files (mobile %s)', async isMobile => {
    const view = (tab: AppTab) => <MainContent {...propsFor(tab)} isMobile={isMobile} />;
    const { rerender } = render(view('files'));
    const editor = await screen.findByDisplayValue('On disk');
    fireEvent.change(editor, { target: { value: 'Unsaved draft' } });
    expect(editor.dataset.dirty).toBe('true');

    rerender(view('chat'));
    expect(screen.queryByRole('textbox', { name: 'File buffer' })).toBeNull();
    expect(editor.dataset.active).toBe('false');

    rerender(view('files'));
    const restored = await screen.findByRole('textbox', { name: 'File buffer' });
    expect(restored).toHaveProperty('value', 'Unsaved draft');
    expect(restored.dataset.dirty).toBe('true');
    expect(restored.dataset.active).toBe('true');
    expect(mocks.readFile).toHaveBeenCalledTimes(1);
  });

  it('routes every chat file open into the Files workbench', async () => {
    const setActiveTab = vi.fn();
    const { rerender } = render(<MainContent {...propsFor('files', setActiveTab)} />);

    expect(await screen.findByRole('textbox', { name: 'File buffer' })).not.toBeNull();

    rerender(<MainContent {...propsFor('chat', setActiveTab)} />);
    expect(screen.queryByRole('textbox', { name: 'File buffer' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open workspace file' }));
    expect(mocks.handleFileOpen).toHaveBeenCalledWith(
      '/workspace/PilotDeck/generated.pptx',
      null,
    );
    expect(setActiveTab).toHaveBeenCalledWith('files');
    expect(screen.queryByRole('textbox', { name: 'File buffer' })).toBeNull();
  });

  it('routes a file-shaped session URL into Files instead of chat', async () => {
    const setActiveTab = vi.fn();
    render(
      <MainContent
        {...propsFor('chat', setActiveTab)}
        misroutedFileFromUrl="/workspace/PilotDeck/report.pdf"
        onMisroutedFileUrlHandled={mocks.onMisroutedFileUrlHandled}
      />,
    );

    await waitFor(() => {
      expect(mocks.handleFileOpen).toHaveBeenCalledWith(
        '/workspace/PilotDeck/report.pdf',
        null,
      );
    });
    expect(setActiveTab).toHaveBeenCalledWith('files');
    expect(setActiveTab).not.toHaveBeenCalledWith('chat');
    expect(mocks.onMisroutedFileUrlHandled).toHaveBeenCalledOnce();
  });

  it('keeps the agent panel collapsible and persists keyboard resizing', async () => {
    render(<MainContent {...propsFor('files')} />);

    const conversationTrigger = await screen.findByTestId('files-conversation-switcher-trigger');
    expect(conversationTrigger.textContent).toContain('filesWorkbench.conversations.newConversation');
    expect(screen.getByRole('button', {
      name: 'filesWorkbench.conversations.newConversation',
    })).toBeTruthy();

    const resizeHandle = screen.getByRole('separator', {
      name: 'filesWorkbench.resizeAssistant',
    });
    expect(resizeHandle.getAttribute('aria-valuenow')).toBe('380');

    fireEvent.keyDown(resizeHandle, { key: 'ArrowLeft' });
    expect(resizeHandle.getAttribute('aria-valuenow')).toBe('396');
    await waitFor(() => {
      expect(localStorage.getItem('pilotdeck:files-assistant-width')).toBe('396');
    });

    const smartChatToggle = screen.getByRole('button', { name: /filesWorkbench\.smartChat|Smart Chat/ });
    expect(smartChatToggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(smartChatToggle);
    expect(screen.queryByRole('separator', { name: 'filesWorkbench.resizeAssistant' })).toBeNull();
    expect(smartChatToggle.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(smartChatToggle);
    expect(screen.getByRole('separator', {
      name: 'filesWorkbench.resizeAssistant',
    }).getAttribute('aria-valuenow')).toBe('396');
    expect(smartChatToggle.getAttribute('aria-pressed')).toBe('true');
  });
});

it.each([true, false])('opens the persisted Git tab in chat review (mobile %s)', async isMobile => {
  const setActiveTab = vi.fn();
  render(<MainContent {...propsFor('git', setActiveTab)} isMobile={isMobile} />);
  expect(await screen.findByTestId('git-review-tab')).toBeTruthy();
  expect(await screen.findByText('工作区干净')).toBeTruthy();
  expect(setActiveTab).toHaveBeenCalledWith('chat');
});
