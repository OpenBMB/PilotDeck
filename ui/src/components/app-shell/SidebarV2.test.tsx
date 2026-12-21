// @vitest-environment jsdom
import type { ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../../types/app';
import { copyTextToClipboard } from '../../utils/clipboard';
import SidebarV2 from './SidebarV2';

const navigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

vi.mock('lucide-react', () => ({
  ChevronRight: () => null,
  Loader2: () => <svg data-testid="running-indicator" />,
  Folder: () => null,
  GitBranch: () => null,
  MessageSquarePlus: () => null,
  Plus: () => null,
  Pencil: () => null,
  Trash2: () => null,
  Copy: () => null,
}));

vi.mock('../../utils/clipboard', () => ({
  copyTextToClipboard: vi.fn(),
}));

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

function renderSidebar(selectedProject: Project | null, extra?: Partial<ComponentProps<typeof SidebarV2>>) {
  const props: ComponentProps<typeof SidebarV2> = {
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
    modulePages: [{ id: 'skills', path: '/skills', label: 'Skills', component: () => null }],
    hasScheduledTasks: true,
    ...extra,
  };

  return render(<SidebarV2 {...props} />);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  navigate.mockReset();
});

describe('SidebarV2 layout', () => {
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

    const brand = screen.getByRole('img', { name: 'PILOTDECK' });
    const brandSources = Array.from(brand.querySelectorAll('img')).map((image) =>
      image.getAttribute('src'),
    );
    expect(brandSources).toHaveLength(2);
    expect(brandSources[0]).toContain('pilotdeck-wordmark-light.png');
    expect(brandSources[1]).toContain('pilotdeck-wordmark-dark.png');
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
    expect(screen.getByText('PilotDeck')).toBeTruthy();
  });

  it('shows the P mark logo when the sidebar is compact', () => {
    localStorage.setItem('sidebar-v2-width', '76');
    renderSidebar(null);

    expect(screen.queryByRole('img', { name: 'PILOTDECK' })).toBeNull();
    const mark = document.querySelector('.brand-mark');
    expect(mark).toBeInstanceOf(HTMLImageElement);
    expect((mark as HTMLImageElement).getAttribute('src')).toBe(
      '/pilotdeck-p-mark-compact.png',
    );
  });

  it('opens scheduled tasks from the sidebar quick action', () => {
    const onSelectTab = vi.fn();
    renderSidebar(null, { onSelectTab });

    fireEvent.click(screen.getByText('Scheduled Tasks'));
    expect(onSelectTab).toHaveBeenCalledWith('cron');
  });

  it('opens module pages from the sidebar composition', () => {
    renderSidebar(null);

    fireEvent.click(screen.getByText('Skills'));
    expect(navigate).toHaveBeenCalledWith('/skills');
  });

  it('lists regular projects by lastActivity descending and excludes general', () => {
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
    const labels = within(list)
      .getAllByText(/test080[67]/)
      .map((node) => node.textContent?.trim());
    expect(labels).toEqual(['test0807', 'test0806']);
    expect(within(list).queryByText('general')).toBeNull();
    expect(within(list).queryByText('General')).toBeNull();
  });

  it('selects a project when its row is clicked', () => {
    const onSelectProject = vi.fn();
    renderSidebar(null, { onSelectProject });

    fireEvent.click(screen.getByRole('button', { name: /^PilotDeck$/ }));

    expect(onSelectProject).toHaveBeenCalledWith(project);
  });

  it('toggles project and conversation lists only from the chevron buttons', () => {
    const onStartNewSession = vi.fn();
    renderSidebar(general, { onStartNewSession });

    const projectsHeading = screen.getByRole('button', { name: 'Collapse projects' }).closest('.tree-heading') as HTMLElement;
    const conversationsHeading = screen.getByRole('button', { name: 'Collapse conversations' }).closest('.tree-heading') as HTMLElement;

    expect(screen.getByText('PilotDeck')).toBeTruthy();
    expect(within(projectsHeading).getByRole('button', { name: /Create new project|创建新项目/ })).toBeTruthy();
    expect(within(conversationsHeading).getByRole('button', { name: /Start a general conversation|新建通用对话/ })).toBeTruthy();

    fireEvent.click(screen.getByText('Projects'));
    expect(screen.getByText('PilotDeck')).toBeTruthy();
    fireEvent.click(within(projectsHeading).getByRole('button', { name: 'Collapse projects' }));
    expect(screen.queryByText('PilotDeck')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand projects' }));
    expect(screen.getByText('PilotDeck')).toBeTruthy();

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
    expect(screen.getByText('PilotDeck')).toBeTruthy();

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
    renderSidebar(null, { onStartNewSession });

    fireEvent.click(screen.getByRole('button', {
      name: /Start a new conversation in PilotDeck|在 PilotDeck 中新建对话/,
    }));
    expect(onStartNewSession).toHaveBeenLastCalledWith(project);

    fireEvent.click(screen.getByRole('button', {
      name: /Start a general conversation|新建通用对话/,
    }));
    expect(onStartNewSession).toHaveBeenLastCalledWith(general);
  });

  it('copies a session id from the session context menu', async () => {
    vi.mocked(copyTextToClipboard).mockResolvedValue(true);
    const chattyProject: Project = {
      ...project,
      sessions: [{ id: 'web:s_session-123', title: 'Session title', lastActivity: '2026-08-01' }],
    };
    renderSidebar(chattyProject, { projects: [general, chattyProject] });

    fireEvent.contextMenu(screen.getByRole('button', { name: /Session title/ }), {
      clientX: 100,
      clientY: 100,
    });
    fireEvent.click(screen.getByRole('menuitem', { name: /Copy session ID|复制 session ID/ }));

    await vi.waitFor(() => {
      expect(copyTextToClipboard).toHaveBeenCalledWith('web:s_session-123');
      expect(screen.queryByRole('menu')).toBeNull();
    });
  });
});

it('renders running, unread and idle indicators in the same slot', () => {
  const withSessions = {...project, sessions:[{id:'running',title:'Running'}, {id:'unread',title:'Unread'}, {id:'idle',title:'Idle'}]};
  const view = renderSidebar(withSessions, {projects:[withSessions],selectedSession:{id:'running'},processingSessions:new Set(['running']),unreadSessionIds:new Set(['running','unread'])});
  expect(view.container.querySelector('[data-session-indicator="running"]')?.getAttribute('data-status')).toBe('processing');
  expect(screen.getByTestId('running-indicator')).toBeTruthy();
  expect(view.container.querySelector('[data-session-indicator="unread"]')?.getAttribute('data-status')).toBe('unread');
  expect(view.container.querySelector('[data-session-indicator="idle"]')?.getAttribute('data-status')).toBe('idle');
});
