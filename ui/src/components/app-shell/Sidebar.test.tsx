// @vitest-environment jsdom
import type { ComponentProps, ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, within, waitFor, type RenderOptions } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestI18n } from '../../i18n/testInstance';
import enSidebar from '../../i18n/locales/en/sidebar.json';
import zhSidebar from '../../i18n/locales/zh-CN/sidebar.json';
import type { Project } from '../../types/app';
import { CronSidebarProvider, useCronSidebar } from '../cron/CronSidebarContext';
import Sidebar from './Sidebar';

const general: Project = {
  name: 'general',
  displayName: 'general',
  fullPath: '/workspace/general',
  sessions: [],
};

const project: Project = {
  name: 'pilotdeck',
  displayName: 'PilotDeck',
  fullPath: '/workspace/PilotDeck',
  sessions: [],
};

function renderSidebar(selectedProject: Project | null, extra?: Partial<ComponentProps<typeof Sidebar>>, options?: RenderOptions) {
  const props: ComponentProps<typeof Sidebar> = {
    projects: [general, project],
    selectedProject,
    selectedSession: null,
    activeTab: 'chat',
    isLoading: false,
    onSelectProject: vi.fn(),
    onSelectSession: vi.fn(),
    onStartNewSession: vi.fn(),
    onStartHomeNewConversation: vi.fn(),
    onCreateProject: vi.fn(),
    onRequestDeleteProject: vi.fn(),
    onRequestDeleteSession: vi.fn(),
    onShowSettings: vi.fn(),
    ...extra,
  };

  const Wrapper = options?.wrapper;
  return {
    ...render(<Sidebar {...props} />, {
      wrapper: ({ children }) => (
        <MemoryRouter>{Wrapper ? <Wrapper>{children}</Wrapper> : children}</MemoryRouter>
      ),
    }),
    props,
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete window.pilotdeckDesktop;
});

function RouteProbe({ children }: { children: ReactNode }) {
  return <>{children}<output data-testid="route">{useLocation().pathname}</output></>;
}

function TaskLayoutProbe() {
  const sidebar = useCronSidebar();
  return <output data-testid="task-compact-state">{String(sidebar?.compact)}</output>;
}
function TaskLayoutWrapper({ children }: { children: ReactNode }) {
  return <CronSidebarProvider onSelect={() => {}}><div className="app-shell">{children}<TaskLayoutProbe /></div></CronSidebarProvider>;
}

describe('Sidebar layout', () => {
  it('replaces the project tree with the task list slot in scheduled-task mode', () => {
    const { container } = renderSidebar(project, { activeTab: 'cron' });
    expect(container.querySelector('[data-cron-sidebar-slot]')).toBeTruthy();
    expect(screen.queryByText('Projects')).toBeNull();
    expect(screen.queryByText('Conversations')).toBeNull();
    expect(screen.getByText('Scheduled Tasks')).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('restores an explicit width equal to the former default', () => {
    localStorage.setItem('sidebar-v2-width', '248');
    const { container } = renderSidebar(project);
    expect(container.querySelector<HTMLElement>('[data-sidebar-root]')!.style.width).toBe('248px');
  });

  it('shares compact width and shell geometry when switching between tasks and chat', () => {
    localStorage.setItem('sidebar-v2-width', '76');
    const { container, rerender, props } = renderSidebar(project, { activeTab: 'cron' }, { wrapper: TaskLayoutWrapper });
    const sidebar = container.querySelector<HTMLElement>('[data-sidebar-root]')!;
    expect(sidebar.style.width).toBe('76px');
    expect(sidebar.classList.contains('compact')).toBe(true);
    expect(sidebar.closest<HTMLElement>('.app-shell')!.style.gridTemplateColumns).toBe('76px 1px minmax(0, 1fr)');
    expect(screen.getByTestId('task-compact-state').textContent).toBe('true');
    expect(screen.queryByRole('img', { name: 'PilotDeck' })).toBeNull();
    rerender(<Sidebar {...props} activeTab="chat" />);
    expect(sidebar.style.width).toBe('76px');
    expect(sidebar.classList.contains('compact')).toBe(true);
    rerender(<Sidebar {...props} activeTab="cron" />);
    expect(sidebar.style.width).toBe('76px');
    expect(sidebar.classList.contains('compact')).toBe(true);
  });

  it('drags tasks through the same compact threshold in both directions and persists the final width', () => {
    localStorage.setItem('sidebar-v2-width', '300');
    const { container } = renderSidebar(project, { activeTab: 'cron' }, { wrapper: TaskLayoutWrapper });
    const sidebar = container.querySelector<HTMLElement>('[data-sidebar-root]')!;
    const resizer = screen.getByRole('separator', { name: 'Resize sidebar' });
    fireEvent.mouseDown(resizer, { clientX: 300 });
    fireEvent.mouseMove(document, { clientX: 100 });
    fireEvent.mouseUp(document);
    expect(sidebar.style.width).toBe('100px');
    expect(sidebar.classList.contains('compact')).toBe(true);
    expect(screen.getByTestId('task-compact-state').textContent).toBe('true');
    expect(localStorage.getItem('sidebar-v2-width')).toBe('100');
    fireEvent.mouseDown(resizer, { clientX: 100 });
    fireEvent.mouseMove(document, { clientX: 300 });
    fireEvent.mouseUp(document);
    expect(sidebar.style.width).toBe('300px');
    expect(sidebar.classList.contains('compact')).toBe(false);
    expect(screen.getByTestId('task-compact-state').textContent).toBe('false');
    expect(sidebar.closest<HTMLElement>('.app-shell')!.style.gridTemplateColumns).toBe('300px 1px minmax(0, 1fr)');
    expect(screen.getByRole('img', { name: 'PilotDeck' })).toBeTruthy();
  });

  it('keeps the full task list layout in the mobile overlay even with a compact desktop preference', () => {
    localStorage.setItem('sidebar-v2-width', '76');
    const { container } = renderSidebar(project, { activeTab: 'cron', isMobile: true }, { wrapper: TaskLayoutWrapper });
    expect(container.querySelector('[data-sidebar-root]')!.classList.contains('compact')).toBe(false);
    expect(screen.getByTestId('task-compact-state').textContent).toBe('false');
  });

  it('distinguishes a project load failure from an empty project list', () => {
    const onRetryLoad = vi.fn();
    renderSidebar(null, {
      projects: [],
      loadError: 'Gateway unavailable',
      onRetryLoad,
    });

    expect(screen.getByRole('status').textContent).toMatch(/temporarily unavailable|暂时无法加载/);
    expect(screen.queryByText(/No projects found|未找到项目/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Retry|重试/ }));
    expect(onRetryLoad).toHaveBeenCalledTimes(1);
  });

  it('shows brand text, quick actions, projects and conversations together', () => {
    renderSidebar(null);

    const brand = screen.getByRole('img', { name: 'PilotDeck' });
    const brandSources = Array.from(brand.querySelectorAll('img')).map((image) =>
      decodeURIComponent(image.src),
    );
    expect(brandSources).toHaveLength(2);
    for (const source of brandSources) {
      expect(source).toMatch(/^data:image\/svg\+xml,<svg/);
      expect(source).toContain('fill="#FF6043"'); // Pico's scarf is present in both themes.
    }
    expect(brandSources[0]).toContain('fill="#0B2353" fill-rule="evenodd"');
    expect(brandSources[1]).toContain('fill="#FFFBEB" fill-rule="evenodd"');
    expect(screen.getByRole('navigation', { name: /Quick actions|Primary actions/ })).toBeTruthy();
    expect(screen.getByText(/New conversation|新对话/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Start a new conversation in PilotDeck|在 PilotDeck 中新建对话/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Start a general conversation|新建通用对话/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Create new project|创建新项目/ })).toBeTruthy();
    expect(screen.getByText('Skills')).toBeTruthy();
    expect(screen.getByText('Scheduled Tasks')).toBeTruthy();
    expect(screen.getByText('Projects')).toBeTruthy();
    expect(screen.getByText('Conversations')).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('keeps both projects and conversations visible when general is selected', () => {
    renderSidebar(general);

    expect(screen.getByText('Projects')).toBeTruthy();
    expect(screen.getByText('Conversations')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^PilotDeck$/ })).toBeTruthy();
  });

  it('keeps a sidebar expansion control when the wordmark is collapsed', () => {
    localStorage.setItem('sidebar-v2-width', '76');
    renderSidebar(null);

    expect(screen.queryByRole('img', { name: 'PilotDeck' })).toBeNull();
    const expand = screen.getByRole('button', { name: /Expand project sidebar|展开项目侧栏/ });
    expect(expand.querySelector('img')).toBeNull();
    fireEvent.click(expand);
    expect(screen.getByRole('img', { name: 'PilotDeck' })).toBeTruthy();
  });

  it.each([
    ['Scheduled Tasks', 'cron'],
    ['Skills', 'skills'],
  ])('opens %s from the sidebar quick action', (label, tab) => {
    const { props } = renderSidebar(null, { onSelectTab: vi.fn() });
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(props.onSelectTab).toHaveBeenCalledExactlyOnceWith(tab);
  });

  it('updates regular project order on preference changes and renames while excluding general', () => {
    const older: Project = {
      name: 'Users-wukai-test0806',
      displayName: 'test0806',
      fullPath: '/tmp/test0806',
      lastActivity: 1787215786943,
      sessions: [],
    };
    const newer: Project = {
      name: 'Users-wukai-test0807',
      displayName: 'test0807',
      fullPath: '/tmp/test0807',
      lastActivity: 1787570906592,
      sessions: [],
    };

    renderSidebar(newer, { projects: [general, older, newer] });

    const list = document.querySelector('.project-tree-list') as HTMLElement;
    expect(list).toBeTruthy();
    const labels = () => within(list)
      .getAllByText(/test080[67]/)
      .map((node) => node.textContent?.trim());
    expect(labels()).toEqual(['test0807', 'test0806']);
    localStorage.setItem('pilotdeck-settings', JSON.stringify({ projectSortOrder: 'name' }));
    act(() => { window.dispatchEvent(new Event('pilotdeck-settings-changed')); });
    expect(labels()).toEqual(['test0806', 'test0807']);
    localStorage.setItem('pilotdeck:customProjectNames', JSON.stringify({ [newer.name]: 'A test0807' }));
    act(() => { window.dispatchEvent(new Event('customnames:changed')); });
    expect(labels()).toEqual(['A test0807', 'test0806']);
    localStorage.removeItem('pilotdeck:customProjectNames');
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'pilotdeck:customProjectNames' })); });
    expect(labels()).toEqual(['test0806', 'test0807']);
    localStorage.removeItem('pilotdeck-settings');
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'pilotdeck-settings' })); });
    expect(labels()).toEqual(['test0807', 'test0806']);
    expect(within(list).queryByText('general')).toBeNull();
    expect(within(list).queryByText('General')).toBeNull();
  });

  it('toggles a project without selecting it when its row is clicked', () => {
    const onSelectProject = vi.fn();
    renderSidebar(null, { onSelectProject });

    const row = screen.getByRole('button', { name: /^PilotDeck$/ });
    expect(row.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(row);
    expect(onSelectProject).not.toHaveBeenCalled();
    expect(row.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('false');
  });

  it('toggles project and conversation lists only from the chevron buttons', () => {
    const onStartNewSession = vi.fn();
    renderSidebar(general, { onStartNewSession });

    const projectsHeading = screen.getByRole('button', { name: 'Collapse projects' }).closest('.tree-heading') as HTMLElement;
    const conversationsHeading = screen.getByRole('button', { name: 'Collapse conversations' }).closest('.tree-heading') as HTMLElement;

    expect(screen.getByRole('button', { name: /^PilotDeck$/ })).toBeTruthy();
    expect(within(projectsHeading).getByRole('button', { name: /Create new project|创建新项目/ })).toBeTruthy();
    expect(within(conversationsHeading).getByRole('button', { name: /Start a general conversation|新建通用对话/ })).toBeTruthy();

    fireEvent.click(screen.getByText('Projects'));
    expect(screen.getByRole('button', { name: /^PilotDeck$/ })).toBeTruthy();
    fireEvent.click(within(projectsHeading).getByRole('button', { name: 'Collapse projects' }));
    expect(screen.queryByRole('button', { name: /^PilotDeck$/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand projects' }));
    expect(screen.getByRole('button', { name: /^PilotDeck$/ })).toBeTruthy();

    fireEvent.click(screen.getByText('Conversations'));
    expect(within(conversationsHeading).getByRole('button', { name: 'Collapse conversations' })).toBeTruthy();
    fireEvent.click(within(conversationsHeading).getByRole('button', { name: 'Collapse conversations' }));
    expect(screen.getByRole('button', { name: 'Expand conversations' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand conversations' }));
    expect(within(conversationsHeading).getByRole('button', { name: 'Collapse conversations' })).toBeTruthy();
  });

  it('starts conversations expanded and keeps the collapse control usable', () => {
    const chattyGeneral: Project = {
      ...general,
      sessions: [{ id: 's1', title: 'hello world', lastActivity: '2026-08-01' }],
    };
    renderSidebar(chattyGeneral, { projects: [chattyGeneral, project] });

    expect(screen.getByRole('button', { name: 'Collapse conversations' })).toBeTruthy();
    expect(screen.getByText('hello world')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^PilotDeck$/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse conversations' }));
    expect(screen.queryByText('hello world')).toBeNull();
  });

  it('starts a home new conversation from the top-left button', () => {
    const onStartHomeNewConversation = vi.fn();
    renderSidebar(general, { onStartHomeNewConversation });

    fireEvent.click(screen.getByText(/New conversation|新对话/));
    expect(onStartHomeNewConversation).toHaveBeenCalledTimes(1);
  });

  it('opens project creation from the Projects heading', () => {
    const onCreateProject = vi.fn();
    renderSidebar(general, { onCreateProject });

    fireEvent.click(screen.getByRole('button', { name: /Create new project|创建新项目/ }));
    expect(onCreateProject).toHaveBeenCalledTimes(1);
  });

  it('starts a project or general conversation from the adjacent action', () => {
    const onStartNewSession = vi.fn();
    renderSidebar(null, { onStartNewSession }, { wrapper: RouteProbe });

    fireEvent.click(screen.getByRole('button', {
      name: /Start a new conversation in PilotDeck|在 PilotDeck 中新建对话/,
    }));
    expect(onStartNewSession).toHaveBeenLastCalledWith(project);
    expect(screen.getByTestId('route').textContent).toBe('/p/pilotdeck');

    fireEvent.click(screen.getByRole('button', {
      name: /Start a general conversation|新建通用对话/,
    }));
    expect(onStartNewSession).toHaveBeenLastCalledWith(general);
    expect(screen.getByTestId('route').textContent).toBe('/p/general');
  });
});

it('renders running, unread and idle indicators in the same slot', () => {
  const withSessions = {...project, sessions:[{id:'running',title:'Running'}, {id:'unread',title:'Unread'}, {id:'idle',title:'Idle'}]};
  const view = renderSidebar(withSessions, {projects:[withSessions],selectedSession:{id:'running'},processingSessions:new Set(['running']),unreadSessionIds:new Set(['running','unread'])});
  expect(view.container.querySelector('[data-session-indicator="running"]')?.getAttribute('data-status')).toBe('processing');
  expect(screen.getByLabelText('Agent is running').querySelector('svg.animate-spin')).toBeTruthy();
  expect(view.container.querySelector('[data-session-indicator="unread"]')?.getAttribute('data-status')).toBe('unread');
  expect(view.container.querySelector('[data-session-indicator="idle"]')?.getAttribute('data-status')).toBe('idle');
});

it('shows waiting questions and approvals ahead of running and unread indicators', () => {
  const withSessions = {...project, sessions:[{id:'question',title:'Question'}, {id:'approval',title:'Approval'}]};
  const view = renderSidebar(withSessions, {projects:[withSessions],processingSessions:new Set(['question','approval']),unreadSessionIds:new Set(['question','approval']),waitingSessions:new Map([['question','question'],['approval','approval']])});
  expect(view.container.querySelector('[data-session-indicator="question"]')?.getAttribute('aria-label')).toMatch(/Waiting for your answer|等待你回答/);
  expect(view.container.querySelector('[data-session-indicator="approval"]')?.getAttribute('aria-label')).toMatch(/Waiting for approval|等待你审批/);
  expect(screen.queryByLabelText('Agent is running')).toBeNull();
  expect(view.container.querySelector('[data-session-indicator] svg.animate-spin')).toBeNull();
});

describe('desktop working-directory actions', () => {
  async function localizedOptions(language = 'en'): Promise<RenderOptions> {
    const i18n = await createTestI18n(language);
    i18n.addResourceBundle('en', 'sidebar', enSidebar);
    i18n.addResourceBundle('zh-CN', 'sidebar', zhSidebar);
    return { wrapper: ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider> };
  }
  it('browses a remote project and its session without calling the native file manager', async () => {
    const openDirectory = vi.fn(), onBrowseRemoteFiles = vi.fn();
    window.pilotdeckDesktop = { platform: 'darwin', openDirectory } as never;
    const remote: Project = { ...project, location: { kind: 'ssh', connectionId: 'host', rootPath: '/srv/app' }, sessions: [{ id: 'remote-session', title: 'Remote chat' }] };
    const view = renderSidebar(remote, { projects: [remote], onBrowseRemoteFiles }, await localizedOptions());
    fireEvent.contextMenu(screen.getByText('PilotDeck'));
    expect(screen.queryByRole('menuitem', { name: 'Open in Finder' })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Browse remote files' }));
    expect(onBrowseRemoteFiles).toHaveBeenLastCalledWith(remote, undefined);
    fireEvent.contextMenu(screen.getByText('Remote chat'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Browse remote files' }));
    expect(onBrowseRemoteFiles).toHaveBeenLastCalledWith(remote, remote.sessions![0]);
    expect(openDirectory).not.toHaveBeenCalled(); expect(view.props.onStartNewSession).not.toHaveBeenCalled();
  });

  it.each([
    ['win32', 'en', 'Open in File Explorer'], ['win32', 'zh-CN', '在文件资源管理器中打开'],
    ['darwin', 'en', 'Open in Finder'], ['darwin', 'zh-CN', '在 Finder 中打开'],
    ['linux', 'en', 'Open in File Manager'], ['linux', 'zh-CN', '在文件管理器中打开'],
  ])('opens the session working directory on %s in %s', async (platform, language, label) => {
    const openDirectory = vi.fn().mockResolvedValue(true);
    window.pilotdeckDesktop = { platform, openDirectory } as never;
    const withSessions = { ...project, sessions: [{ id: 'native', title: 'Native chat', cwd: '/worktree/space 中文' }] };
    const onSelectSession = vi.fn();
    renderSidebar(withSessions, { projects: [withSessions], onSelectSession }, await localizedOptions(language));
    fireEvent.contextMenu(screen.getByText('Native chat'), { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole('menuitem', { name: label }));
    await waitFor(() => expect(openDirectory).toHaveBeenCalledWith('/worktree/space 中文'));
    expect(onSelectSession).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens the project directory when a conversation has no recorded cwd', async () => {
    const openDirectory = vi.fn().mockResolvedValue(true);
    window.pilotdeckDesktop = { platform: 'win32', openDirectory } as never;
    const withSessions = { ...project, sessions: [{ id: 'fallback', title: 'Fallback chat' }] };
    renderSidebar(withSessions, { projects: [withSessions] }, await localizedOptions());
    fireEvent.contextMenu(screen.getByText('Fallback chat'));
    fireEvent.click(screen.getByRole('menuitem', { name: /Open in File Explorer|在文件资源管理器中打开/ }));
    await waitFor(() => expect(openDirectory).toHaveBeenCalledWith(project.fullPath));
    fireEvent.contextMenu(screen.getByRole('button', { name: /^PilotDeck$/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Open in File Explorer|在文件资源管理器中打开/ }));
    await waitFor(() => expect(openDirectory).toHaveBeenCalledTimes(2));
  });

  it.each([general.fullPath, '/previous/general'])('uses the current General workspace instead of stale cwd %s', async (cwd) => {
    const openDirectory = vi.fn().mockResolvedValue(true);
    window.pilotdeckDesktop = { platform: 'darwin', openDirectory } as never;
    const withSessions = { ...general, workspaceCwd: '/managed/workspace', sessions: [{ id: 'general-chat', title: 'General chat', cwd }] };
    renderSidebar(withSessions, { projects: [withSessions] }, await localizedOptions());
    fireEvent.contextMenu(screen.getByText('General chat'));
    fireEvent.click(screen.getByRole('menuitem', { name: /Open in Finder|在 Finder 中打开/ }));
    await waitFor(() => expect(openDirectory).toHaveBeenCalledWith('/managed/workspace'));
  });

  it('keeps native file manager actions out of the browser', () => {
    renderSidebar(project);
    fireEvent.contextMenu(screen.getByRole('button', { name: /^PilotDeck$/ }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
  });

  it('inherits the parent working directory for a background conversation', async () => {
    const openDirectory = vi.fn().mockResolvedValue(true);
    window.pilotdeckDesktop = { platform: 'linux', openDirectory } as never;
    const withSessions: Project = { ...project, sessions: [
      { id: 'parent', title: 'Parent chat', cwd: '/worktree/parent' },
      { id: 'background', title: 'Background chat', parentSessionId: 'parent', sessionKind: 'background_task' },
    ] };
    renderSidebar(withSessions, { projects: [withSessions] }, await localizedOptions());
    fireEvent.contextMenu(screen.getByText('Background chat'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open in File Manager' }));
    await waitFor(() => expect(openDirectory).toHaveBeenCalledWith('/worktree/parent'));
  });

  it('hides the action when General has no working directory', async () => {
    window.pilotdeckDesktop = { platform: 'darwin', openDirectory: vi.fn() } as never;
    const withSessions = { ...general, sessions: [{ id: 'legacy', title: 'Legacy general chat', cwd: general.fullPath }] };
    renderSidebar(withSessions, { projects: [withSessions] }, await localizedOptions());
    fireEvent.contextMenu(screen.getByText('Legacy general chat'));
    expect(screen.queryByRole('menuitem', { name: 'Open in Finder' })).toBeNull();
  });

  it.each([false, 'reject'])('reports a localized failure when opening returns %s', async failure => {
    const openDirectory = failure === false ? vi.fn().mockResolvedValue(false) : vi.fn().mockRejectedValue(new Error('missing'));
    window.pilotdeckDesktop = { platform: 'win32', openDirectory } as never;
    const toast = vi.fn();
    window.addEventListener('pilotdeck:toast', toast);
    try {
      renderSidebar(project, undefined, await localizedOptions(failure === false ? 'en' : 'zh-CN'));
      fireEvent.contextMenu(screen.getByRole('button', { name: /^PilotDeck$/ }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Open in File Explorer|在文件资源管理器中打开/ }));
      await waitFor(() => expect(toast).toHaveBeenCalledOnce());
      expect(toast.mock.calls[0][0].detail).toMatchObject({ kind: 'error' });
      expect(toast.mock.calls[0][0].detail.message).toMatch(/Could not open the working directory|无法打开工作目录/);
    } finally { window.removeEventListener('pilotdeck:toast', toast); }
  });
});
