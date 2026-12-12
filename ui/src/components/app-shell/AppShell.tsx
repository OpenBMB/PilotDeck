import { useTaskReminders } from '../cron/useTaskReminders';
import { useDesktopCommands } from '../desktop/useDesktopCommands';
import { useAuth } from '../auth/context/AuthContext';
import { SessionViewReadyContext, useSessionIndicators } from './useSessionIndicators';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMatch, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ReactDOM from 'react-dom';
import {
  SkillConversationContext,
  type ConversationSkill,
  type SkillConversationRequest,
} from '../../contexts/SkillConversationContext';
import { useWebSocket } from '../../contexts/WebSocketContext';
import { useDeviceSettings } from '../../hooks/useDeviceSettings';
import { useSessionProtection } from '../../hooks/useSessionProtection';
import { useProjectsState } from '../../hooks/useProjectsState';
import Settings from '../settings/Settings';
import CreateWorkspaceModal from '../onboarding/view/subcomponents/CreateWorkspaceModal';
import { normalizeProjectForSettings, type SettingsProject } from '../../lib/projectSettings';
import {
  sessionDisplayTitle,
  setSessionCustomTitle,
} from '../../lib/customNames';
import {
  getSessionRequestParams,
  isBackgroundTaskSession,
  type AppTab,
  type Project,
  type ProjectSession,
} from '../../types/app';
import { api } from '../../utils/api';
import { useRejectExternalFileDropOutsideTargets } from '../../utils/externalFileDrop';
import { resolveMarkdownFileHref } from '../chat/utils/resolveMarkdownFileHref';
import { useCompanionEnabled } from '../desktop/useCompanionEnabled';
import type { SessionNavigationOptions } from '../main-content/types/types';
import { getSettingsPathFromTab } from '../settings/navigation';
import { ConnectionBanner } from '../ui/ConnectionBanner';
import Sidebar from './Sidebar';
import MainArea from './MainArea';
import { CronSidebarProvider } from '../cron/CronSidebarContext';
import GlobalSearchDialog from '../global-search/GlobalSearchDialog';
import { GlobalSearchProvider, useGlobalSearch, type GlobalSearchResult } from '../global-search/GlobalSearchContext';
import { useWorkspaceUpload } from '../file-tree/hooks/useWorkspaceUpload';
import {
  chooseDefaultProject,
  resolveHomeNewConversationProject,
} from './appShellSelection';
import {
  getDedicatedTabPath,
  SCHEDULED_TASKS_PATH,
  SETTINGS_PATH,
  SKILLS_PATH,
  useSettingsRouteMatch,
} from './appRoutes';

const DesktopCompanion = lazy(() => import('../desktop/DesktopCompanion'));

type TypedSettingsProps = {
  onClose: () => void;
  projects: SettingsProject[];
  section?: string;
};

type DeleteSessionTarget = {
  project: Project;
  session: ProjectSession;
};

const SettingsComponent = Settings as unknown as (props: TypedSettingsProps) => JSX.Element;

// The application shell owns navigation and shared project/session state.
export default function AppShell() {
  const { user } = useAuth();
  return <GlobalSearchProvider userKey={String(user?.id ?? user?.username ?? 'local')}><AppShellContent /></GlobalSearchProvider>;
}

function AppShellContent() {
  const globalSearch = useGlobalSearch();
  useRejectExternalFileDropOutsideTargets();
  useTaskReminders();
  const navigate = useNavigate();
  const [skillConversationRequest, setSkillConversationRequest] =
    useState<SkillConversationRequest | null>(null);
  const consumeSkillConversation = useCallback((id: string) => {
    setSkillConversationRequest((request) => (request?.id === id ? null : request));
  }, []);
  // Match the application routes and hoist params up. A single wildcard route
  // owns this shell so state survives every URL transition.
  const matchProjectChat = useMatch('/p/:projectName/c/:sessionId');
  const matchProject = useMatch('/p/:projectName');
  const matchLegacySession = useMatch('/session/:sessionId');
  const matchScheduledTasks = useMatch(SCHEDULED_TASKS_PATH);
  const matchSkills = useMatch(SKILLS_PATH);
  const settingsRouteMatch = useSettingsRouteMatch();
  const isSettingsRoute = Boolean(settingsRouteMatch);
  const settingsSection = settingsRouteMatch?.params.section;
  const dedicatedTab = matchSkills
    ? 'skills' as const
    : matchScheduledTasks
      ? 'cron' as const
      : null;
  const isDedicatedRoute = dedicatedTab !== null || isSettingsRoute;
  const projectNameParam =
    matchProjectChat?.params.projectName ?? matchProject?.params.projectName ?? undefined;
  const requestedSessionId =
    matchProjectChat?.params.sessionId ?? matchLegacySession?.params.sessionId ?? undefined;
  const sessionId = requestedSessionId?.startsWith('cron:') ? undefined : requestedSessionId;
  useEffect(() => {
    if (requestedSessionId?.startsWith('cron:')) {
      navigate(`${SCHEDULED_TASKS_PATH}?taskId=${encodeURIComponent(requestedSessionId.split(':')[1])}`, { replace: true });
    }
  }, [requestedSessionId, navigate]);
  const { t } = useTranslation('common');

  const { isMobile } = useDeviceSettings({ trackPWA: false });
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [filesOpenRequest, setFilesOpenRequest] = useState<{ projectName: string; sequence: number }>();
  const { ws, sendMessage, isConnected, subscribe } = useWebSocket();
  const wasConnectedRef = useRef(false);
  const { user } = useAuth();
  const [readySessionId, setReadySessionId] = useState<string | null>(null);

  const {
    activeSessions,
    processingSessions: localProcessingSessions,
    markSessionAsActive,
    markSessionAsInactive,
    markSessionAsProcessing,
    markSessionAsNotProcessing,
    replaceTemporarySession,
  } = useSessionProtection();

  const {
    selectedProject,
    selectedSession,
    activeTab,
    sidebarOpen,
    isLoadingProjects,
    externalMessageUpdate,
    externalMessageUpdateTarget,
    setActiveTab,
    setSelectedSession,
    setSidebarOpen,
    setIsInputFocused,
    refreshProjectsSilently,
    addCreatedProject,
    sidebarSharedProps,
    handleProjectSelect,
    handleSessionSelect,
    handleNewSession,
    handleDeselectProject,
    handleResetProjectSessionPreview,
    setSelectedProject,
    draftSessionProjectName,
    loadMoreSessions,
    loadingMoreProjectIds,
    bumpSessionActivity,
    replaceOptimisticInProjects,
    dropOptimisticInProjects,
  } = useProjectsState({
    sessionId,
    navigate,
    subscribe,
    isMobile,
    activeSessions,
  });
  const shownWorkspaceNotice = useRef('');
  useEffect(() => {
    const general = sidebarSharedProps.projects.find(project => project.name === 'general');
    const notice = general?.workspaceNotice;
    if (!notice && !general?.workspaceUnavailable) return;
    const key = JSON.stringify({ notice, unavailable: general?.workspaceUnavailable, profile: general?.fullPath });
    if (shownWorkspaceNotice.current === key) return;
    shownWorkspaceNotice.current = key;
    try {
      if (localStorage.getItem('pilotdeck-workspace-notice') === key) return;
      localStorage.setItem('pilotdeck-workspace-notice', key);
    } catch { /* The per-mount guard still prevents repeated notifications. */ }
    window.dispatchEvent(new CustomEvent('pilotdeck:toast', { detail: {
      kind: general?.workspaceUnavailable ? 'error' : 'info',
      message: general?.workspaceUnavailable ? t('settings:generalWorkspace.unavailableError') : t('settings:generalWorkspace.defaultAdjusted', notice!),
    } }));
  }, [sidebarSharedProps.projects, t]);
  // The wildcard route keeps this owner mounted across dedicated pages too.
  const workspaceUpload = useWorkspaceUpload(selectedProject?.name);
  const workspaceTab = activeTab === 'cron' || activeTab === 'skills' ? 'chat' : activeTab;
  const shellActiveTab = dedicatedTab ?? workspaceTab;
  const notificationSessionNames = useMemo(() => Object.fromEntries(sidebarSharedProps.projects.flatMap(project =>
    (project.sessions ?? []).map(session => [session.id, sessionDisplayTitle(session)]))), [sidebarSharedProps.projects]);
  const companionEnabled = useCompanionEnabled();
  const indicators = useSessionIndicators({
    companion: Boolean(companionEnabled),
    scope: String(user?.id ?? 'local'),
    viewedSessionId: !isSettingsRoute && shellActiveTab === 'chat' && selectedSession?.id === readySessionId ? readySessionId : null,
    subscribe, sendMessage, isConnected,
    sessionNames: notificationSessionNames,
  });
  const { processingSessions: remoteProcessingSessions, waitingSessions, unreadSessionIds, markRead, acknowledge, selectSession: acknowledgeNavigation } = indicators;
  // Composer callbacks cover the interval before the server sees a new send.
  const processingSessions = useMemo(() => new Set([...localProcessingSessions, ...remoteProcessingSessions]), [localProcessingSessions, remoteProcessingSessions]);
  useEffect(() => subscribe(message => {
    if (message?.type === 'session-activity' && !message.activity?.processing) markSessionAsNotProcessing(message.activity?.sessionId);
    if (message?.type === 'session-activity-snapshot' && Array.isArray(message.activities)) {
      const running = new Set(message.activities.filter((item: any) => item.processing).map((item: any) => item.sessionId));
      for (const id of localProcessingSessions) if (!running.has(id)) markSessionAsNotProcessing(id);
    }
  }), [subscribe, localProcessingSessions, markSessionAsNotProcessing]);



  const misroutedFileFromUrl = useMemo(() => {
    if (!sessionId) return null;
    const filePath = resolveMarkdownFileHref(`/session/${sessionId}`);
    if (!filePath) return null;
    if (isLoadingProjects) return filePath;
    const hasMatchingSession = sidebarSharedProps.projects.some((project) =>
      (project.sessions ?? []).some((session) => session.id === sessionId),
    );
    return hasMatchingSession ? null : filePath;
  }, [sessionId, isLoadingProjects, sidebarSharedProps.projects]);

  const handleMisroutedFileUrlHandled = useCallback(() => {
    const target = selectedProject
      ? `/p/${encodeURIComponent(selectedProject.name)}`
      : '/';
    navigate(target, { replace: true });
  }, [navigate, selectedProject]);

  // Sync URL projectName -> selectedProject for deep links like /p/:projectName.
  // When the URL also carries a session id (/p/.../c/:sessionId or
  // /session/:sessionId) we let useProjectsState own the resolution because
  // it sets BOTH the project and the session in one effect, avoiding a race
  // where this hook would clear the session via handleProjectSelect.
  useEffect(() => {
    if (!projectNameParam) return;
    if (sessionId) return;
    if (selectedProject?.name === projectNameParam) return;
    const target = sidebarSharedProps.projects.find((p) => p.name === projectNameParam);
    if (target) {
      handleProjectSelect(target);
      // handleProjectSelect unconditionally navigates to '/' — put the URL back.
      navigate(`/p/${encodeURIComponent(projectNameParam)}`, { replace: true });
    }
  }, [
    projectNameParam,
    sessionId,
    selectedProject?.name,
    sidebarSharedProps.projects,
    handleProjectSelect,
    navigate,
  ]);

  // Default selection: use General as the canonical conversation context.
  // Explicit project/session URLs still own selection and are never overridden.
  const didDefaultProjectRef = useRef(false);
  useEffect(() => {
    if (didDefaultProjectRef.current) return;
    if (isLoadingProjects) return;
    if (selectedProject) {
      didDefaultProjectRef.current = true;
      return;
    }
    if (projectNameParam || sessionId) {
      didDefaultProjectRef.current = true;
      return;
    }
    const target = chooseDefaultProject(sidebarSharedProps.projects);
    if (!target) return;
    if (isDedicatedRoute) {
      setSelectedProject(target);
      didDefaultProjectRef.current = true;
      return;
    }
    handleProjectSelect(target);
    navigate(`/p/${encodeURIComponent(target.name)}`, { replace: true });
    didDefaultProjectRef.current = true;
  }, [
    isLoadingProjects,
    selectedProject,
    projectNameParam,
    sessionId,
    isDedicatedRoute,
    sidebarSharedProps.projects,
    handleProjectSelect,
    navigate,
    setSelectedProject,
  ]);

  useEffect(() => {
    window.refreshProjects = refreshProjectsSilently;
    return () => {
      if (window.refreshProjects === refreshProjectsSilently) {
        delete window.refreshProjects;
      }
    };
  }, [refreshProjectsSilently]);

  const openSettingsPage = useCallback(
    (tab = 'appearance') => {
      navigate(getSettingsPathFromTab(tab));
    },
    [navigate],
  );

  useEffect(() => {
    window.openSettings = openSettingsPage;
    return () => {
      if (window.openSettings === openSettingsPage) {
        delete window.openSettings;
      }
    };
  }, [openSettingsPage]);

  // Resolve a project by name (exact match first, then case-insensitive on
  // both the directory name and the user-facing displayName, then a relaxed
  // case-insensitive substring) and select it via the same handler the
  // sidebar uses, so the chat slash command `/switch-project xxx` can hop
  // between projects without a manual click.
  const switchProject = useCallback(
    (projectName: string): boolean => {
      const trimmed = (projectName ?? '').trim();
      if (!trimmed) return false;

      const list = sidebarSharedProps.projects;
      const exact = list.find((p) => p.name === trimmed);
      const ciExact =
        exact ??
        list.find(
          (p) =>
            p.name.toLowerCase() === trimmed.toLowerCase() ||
            (p.displayName ?? '').toLowerCase() === trimmed.toLowerCase(),
        );
      const fuzzy =
        ciExact ??
        list.find(
          (p) =>
            p.name.toLowerCase().includes(trimmed.toLowerCase()) ||
            (p.displayName ?? '').toLowerCase().includes(trimmed.toLowerCase()),
        );
      const target = fuzzy;
      if (!target) return false;

      handleProjectSelect(target);
      navigate(`/p/${encodeURIComponent(target.name)}`);
      return true;
    },
    [handleProjectSelect, navigate, sidebarSharedProps.projects],
  );

  useEffect(() => {
    window.switchProject = switchProject;
    return () => {
      if (window.switchProject === switchProject) {
        delete window.switchProject;
      }
    };
  }, [switchProject]);

  useEffect(() => {
    if (typeof navigator === 'undefined') {
      return undefined;
    }

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      const message = event.data;
      if (!message || message.type !== 'notification:navigate') return;
      if (user?.id !== undefined && message.scope && String(user.id) !== message.scope) return;

      // Provider hint from notifications is no longer stored; all sessions
      // go through the unified pilotdeck gateway.

      if (message.kind === 'reminder' && typeof message.taskId === 'string') {
        setSidebarOpen(false);
        navigate(`/cron?taskId=${encodeURIComponent(message.taskId)}`);
        return;
      }
      setActiveTab('chat');
      setSidebarOpen(false);
      void refreshProjectsSilently();

      if (typeof message.sessionId === 'string' && message.sessionId) {
        acknowledgeNavigation(message.sessionId);
        navigate(`/session/${encodeURIComponent(message.sessionId)}`);
        return;
      }
      navigate('/');
    };

    const handleNativeNavigation = (data: any) => handleServiceWorkerMessage({ data: { ...data, type: 'notification:navigate' } } as MessageEvent);
    const handleBrowserNavigation = (event: Event) => handleNativeNavigation((event as CustomEvent).detail);
    const unsubscribeNative = window.pilotdeckDesktop?.onNotificationNavigate?.(handleNativeNavigation);
    window.addEventListener('pilotdeck:notification-navigate', handleBrowserNavigation);
    navigator.serviceWorker?.addEventListener('message', handleServiceWorkerMessage);
    return () => {
      unsubscribeNative?.();
      window.removeEventListener('pilotdeck:notification-navigate', handleBrowserNavigation);
      navigator.serviceWorker?.removeEventListener('message', handleServiceWorkerMessage);
    };
  }, [navigate, refreshProjectsSilently, setActiveTab, setSidebarOpen, acknowledgeNavigation, user?.id]);

  useEffect(() => {
    const isReconnect = isConnected && !wasConnectedRef.current;
    if (isReconnect) {
      wasConnectedRef.current = true;
    } else if (!isConnected) {
      wasConnectedRef.current = false;
    }

    if (isConnected && selectedSession?.id) {
      sendMessage({
        type: 'get-pending-permissions',
        sessionId: selectedSession.id,
      });
    }
  }, [isConnected, selectedSession?.id, sendMessage]);

  const onShowSettings = useCallback(() => {
    navigate(SETTINGS_PATH);
  }, [navigate]);
  const onCloseSettings = useCallback(() => {
    const target = selectedSession
      ? `/session/${selectedSession.id}`
      : selectedProject
        ? `/p/${encodeURIComponent(selectedProject.name)}`
        : '/';
    navigate(target);
  }, [navigate, selectedProject, selectedSession]);
  const onMenuClick = useCallback(() => setSidebarOpen(true), [setSidebarOpen]);
  const onCronTaskSelected = useCallback(() => { if (isMobile) setSidebarOpen(false); }, [isMobile, setSidebarOpen]);
  const onCollapseSidebar = useCallback(() => {
    if (isMobile) {
      setSidebarOpen(false);
    } else {
      setDesktopSidebarOpen(false);
    }
  }, [isMobile, setSidebarOpen]);
  const onOpenDesktopSidebar = useCallback(() => {
    setDesktopSidebarOpen(true);
  }, []);

  useEffect(() => {
    if (!isMobile && activeTab === 'files') {
      setDesktopSidebarOpen(true);
    }
  }, [activeTab, isMobile]);

  // Create-workspace dialog (same form as onboarding's last step). The
  // sidebar's Projects-section "+" opens this; row-level "+" is for new sessions.
  const [showNewProject, setShowNewProject] = useState(false);
  const handleOpenNewProject = useCallback(() => setShowNewProject(true), []);
  const handleCloseNewProject = useCallback(() => setShowNewProject(false), []);
  const handleProjectCreated = useCallback((project?: Record<string, unknown>) => {
    setShowNewProject(false);

    // Auto-jump into the new project's empty new-conversation screen so the
    // user doesn't accidentally keep chatting under the previously selected
    // project (typically "general") after closing the wizard. The wizard
    // hands back the freshly created project from POST /create-workspace
    // (and the clone SSE complete event), which is the same `{ name,
    // displayName, fullPath, path }` shape as the sidebar list entries.
    const projectName = typeof project?.name === 'string' ? project.name : '';
    if (!projectName) {
      void refreshProjectsSilently();
      return;
    }
    const newProject = project as Project;
    addCreatedProject(newProject);
    handleNewSession(newProject);
    navigate(`/p/${encodeURIComponent(projectName)}`);
    setActiveTab('chat');
  }, [addCreatedProject, handleNewSession, navigate, refreshProjectsSilently, setActiveTab]);

  // Project deletion: hover-revealed trash button on each row -> confirm dialog
  // -> DELETE /api/projects/:name (force=true). Reuses the shared cleanup callback
  // from useProjectsState to clear selection + redirect when the deleted project
  // was active.
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const handleRequestDeleteProject = useCallback((project: Project) => {
    setDeleteError(null);
    setDeleteTarget(project);
  }, []);
  const handleCancelDelete = useCallback(() => {
    if (isDeletingProject) return;
    setDeleteTarget(null);
    setDeleteError(null);
  }, [isDeletingProject]);
	  const handleConfirmDelete = useCallback(async () => {
	    if (!deleteTarget) return;
	    const target = deleteTarget;
    setIsDeletingProject(true);
    setDeleteError(null);
    try {
      const response = await api.deleteProject(target.name, true);
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || t('uiText.httpFailed', { status: response.status }));
      }
      sidebarSharedProps.onProjectDelete?.(target.name);
      await refreshProjectsSilently();
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : t('uiText.deleteProjectFailed'));
    } finally {
      setIsDeletingProject(false);
	    }
	  }, [deleteTarget, refreshProjectsSilently, sidebarSharedProps, t]);

	  const [deleteSessionTarget, setDeleteSessionTarget] = useState<DeleteSessionTarget | null>(null);
	  const [isDeletingSession, setIsDeletingSession] = useState(false);
	  const [deleteSessionError, setDeleteSessionError] = useState<string | null>(null);
	  const handleRequestDeleteSession = useCallback(
	    (project: Project, session: ProjectSession) => {
	      setDeleteSessionError(null);
	      setDeleteSessionTarget({ project, session });
	    },
	    [],
	  );
	  const handleCancelDeleteSession = useCallback(() => {
	    if (isDeletingSession) return;
	    setDeleteSessionTarget(null);
	    setDeleteSessionError(null);
	  }, [isDeletingSession]);
	  const handleConfirmDeleteSession = useCallback(async () => {
	    if (!deleteSessionTarget) return;

	    const { project, session } = deleteSessionTarget;
	    setIsDeletingSession(true);
	    setDeleteSessionError(null);

	    try {
	      const response = isBackgroundTaskSession(session)
	        ? await api.deleteSession(project.name, session.id, getSessionRequestParams(session))
	        : await api.deleteSession(project.name, session.id);

	      if (!response.ok) {
	        const body = (await response.json().catch(() => ({}))) as { error?: string };
	        throw new Error(body.error || t('uiText.httpFailed', { status: response.status }));
	      }

	      sidebarSharedProps.onSessionDelete?.(session.id);
	      markRead(session.id);
	      setSessionCustomTitle(session.id, null);
	      await refreshProjectsSilently();
	      setDeleteSessionTarget(null);
	    } catch (err) {
	      setDeleteSessionError(err instanceof Error ? err.message : t('uiText.deleteSessionFailed'));
	    } finally {
	      setIsDeletingSession(false);
	    }
	  }, [deleteSessionTarget, refreshProjectsSilently, sidebarSharedProps, t, markRead]);

  const handleSelectProject = useCallback(
    (project: Project) => {
      handleProjectSelect(project);
      navigate(`/p/${encodeURIComponent(project.name)}`);
    },
    [handleProjectSelect, navigate],
  );

  const handleSelectSession = useCallback(
    (
      project: Project,
      sessId: string,
      fallbackSession?: ProjectSession,
      options?: SessionNavigationOptions,
    ) => {
      acknowledgeNavigation(sessId);
      if (project.name !== selectedProject?.name) {
        handleProjectSelect(project);
      }
      const target = (project.sessions ?? []).find((s) => s.id === sessId);
      if (target) {
        handleSessionSelect(fallbackSession ? { ...target, ...fallbackSession } : target);
      } else if (fallbackSession) {
        handleSessionSelect(fallbackSession);
      } else {
        navigate(`/session/${sessId}`);
      }
      if (!options?.preserveActiveTab) {
        setActiveTab('chat');
      }
    },
    [handleProjectSelect, handleSessionSelect, navigate, selectedProject?.name, setActiveTab, acknowledgeNavigation],
  );

  const workspacePath = selectedSession
    ? `/session/${selectedSession.id}`
    : selectedProject
      ? `/p/${encodeURIComponent(selectedProject.name)}`
      : '/';

  const handleSelectTab = useCallback(
    (tab: AppTab) => {
      const dedicatedPath = getDedicatedTabPath(tab);
      if (dedicatedPath) {
        if (dedicatedTab !== tab) {
          navigate(dedicatedPath);
        }
        return;
      }
      // `home` is retained only for old persisted state / links. The Agent
      // surface now owns both the welcome/new-session state and transcripts.
      if (tab === 'home') {
        acknowledgeNavigation(null);
        setSelectedSession(null);
        const target = selectedProject
          ? `/p/${encodeURIComponent(selectedProject.name)}`
          : '/';
        if (window.location.pathname !== target) {
          navigate(target);
        }
        setActiveTab('chat');
        return;
      }
      if (isDedicatedRoute) {
        navigate(workspacePath);
      }
      setActiveTab(tab);
    },
    [
      dedicatedTab,
      isDedicatedRoute,
      navigate,
      selectedProject,
      setActiveTab,
      setSelectedSession,
      workspacePath,
      acknowledgeNavigation,
    ],
  );

  const handleStartNewSession = useCallback(
    (project: Project, options?: SessionNavigationOptions) => {
      didDefaultProjectRef.current = true;
      acknowledgeNavigation(null);
      handleNewSession(project);
      navigate(`/p/${encodeURIComponent(project.name)}`);
      setActiveTab(options?.preserveActiveTab ? 'files' : 'chat');
    },
    [handleNewSession, navigate, setActiveTab, acknowledgeNavigation],
  );

  const handleSkillsProjectChange = useCallback((project: Project | null) => {
    acknowledgeNavigation(null);
    setSelectedProject(project);
    setSelectedSession(null);
  }, [acknowledgeNavigation, setSelectedProject, setSelectedSession]);

  const handleUseSkill = useCallback((skill: ConversationSkill, project: Project | null) => {
    const target = project ?? sidebarSharedProps.projects.find((item) => item.name === 'general');
    const projectPath = target?.fullPath || target?.path;
    if (!target || !projectPath) return;
    setSkillConversationRequest({ id: crypto.randomUUID(), projectPath, skill });
    handleStartNewSession(target);
  }, [sidebarSharedProps.projects, handleStartNewSession]);

  const handleHomeNewConversation = useCallback(() => {
    const draftProject = resolveHomeNewConversationProject({
      selectedProject,
      selectedSession,
      projectNameParam,
      projects: sidebarSharedProps.projects,
    });
    if (!draftProject) return;
    handleStartNewSession(draftProject);
  }, [
    handleStartNewSession,
    projectNameParam,
    selectedProject,
    selectedSession,
    sidebarSharedProps.projects,
  ]);

  useDesktopCommands({
    canNewConversation: !isLoadingProjects && Boolean(resolveHomeNewConversationProject({
      selectedProject, selectedSession, projectNameParam, projects: sidebarSharedProps.projects,
    })),
    hasProject: Boolean(selectedProject && selectedProject.capabilities?.files !== false && selectedProject.kind !== 'general' && selectedProject.name !== 'general'),
    canFind: true,
    sidebarVisible: desktopSidebarOpen && !isSettingsRoute,
    integrateMacCaption: desktopSidebarOpen && !isMobile && !isSettingsRoute && isConnected,
    execute: command => {
      switch (command) {
        case 'new-conversation': handleHomeNewConversation(); break;
        case 'new-project': handleOpenNewProject(); break;
        case 'settings': onShowSettings(); break;
        case 'check-updates':
          if (isSettingsRoute) window.dispatchEvent(new Event('pilotdeck:check-updates'));
          navigate(`${SETTINGS_PATH}/about`);
          break;
        case 'find': window.dispatchEvent(new Event('pilotdeck:find')); break;
        case 'toggle-sidebar':
          if (isSettingsRoute) onCloseSettings();
          setDesktopSidebarOpen(value => isSettingsRoute ? true : !value);
          break;
        case 'chat': handleSelectTab('chat'); break;
        case 'files': handleSelectTab('files'); break;
        case 'skills': handleSelectTab('skills'); break;
        case 'scheduled-tasks': handleSelectTab('cron'); break;
      }
    },
  });

  const handleSessionActivityBump = useCallback(
    (projectName: string, sessionId: string, optimisticTitle?: string, inputId?: string) => {
      return bumpSessionActivity(projectName, sessionId, optimisticTitle, inputId);
    },
    [bumpSessionActivity],
  );

  // Wrap the two session-lifecycle callbacks coming out of useSessionProtection
  // so they also reconcile the optimistic placeholder rows in the sidebar:
  //  · `session_created` → swap `new-session-*` in projects.sessions for the
  //    real id in-place (no flicker).
  //  · `complete` / `error` → drop any leftover `new-session-*` placeholder
  //    that was never replaced (agent never emitted session_created).
  const handleReplaceTemporarySession = useCallback(
    (realSessionId?: string | null) => {
      replaceTemporarySession(realSessionId);
      if (realSessionId) replaceOptimisticInProjects(realSessionId);
    },
    [replaceTemporarySession, replaceOptimisticInProjects],
  );

  const handleSessionInactive = useCallback(
    (sessionId?: string | null) => {
      markSessionAsInactive(sessionId);
      if (sessionId) dropOptimisticInProjects(sessionId);
    },
    [markSessionAsInactive, dropOptimisticInProjects],
  );

  const sidebar = (
    <Sidebar
      projects={sidebarSharedProps.projects}
      selectedProject={selectedProject}
      selectedSession={selectedSession}
      activeTab={shellActiveTab}
      isLoading={isLoadingProjects}
      loadError={sidebarSharedProps.loadError}
      onRetryLoad={sidebarSharedProps.onRetryLoad}
      isMobile={isMobile}
      processingSessions={processingSessions}
      waitingSessions={waitingSessions}
      unreadSessionIds={unreadSessionIds}
      onBrowseRemoteFiles={(project, session) => {
        if (session) handleSelectSession(project, session.id, session, { preserveActiveTab: true });
        else if (project.name !== selectedProject?.name) handleSelectProject(project);
        else if (isDedicatedRoute) navigate(workspacePath);
        setActiveTab('files');
        setFilesOpenRequest(previous => ({ projectName: project.name, sequence: (previous?.sequence ?? 0) + 1 }));
      }}
      onSelectProject={handleSelectProject}
      onSelectSession={handleSelectSession}
      onStartNewSession={handleStartNewSession}
      onStartHomeNewConversation={handleHomeNewConversation}
      onOpenGlobalSearch={globalSearch?.open}
      onCreateProject={handleOpenNewProject}
      pendingDraftProjectName={draftSessionProjectName}
	      onRequestDeleteProject={handleRequestDeleteProject}
	      onRequestDeleteSession={handleRequestDeleteSession}
	      onSelectTab={handleSelectTab}
	      onShowSettings={onShowSettings}
	      onDeselectProject={handleDeselectProject}
	      onResetProjectSessionPreview={handleResetProjectSessionPreview}
	      onCollapse={onCollapseSidebar}
	      onLoadMoreSessions={loadMoreSessions}
	      loadingMoreProjectIds={loadingMoreProjectIds}
	    />
  );

  return (
    <CronSidebarProvider onSelect={onCronTaskSelected}>
    <SessionViewReadyContext.Provider value={setReadySessionId}>
    <div className="app-root fixed inset-0 flex flex-col font-sans text-neutral-900 dark:text-neutral-100">
      <ConnectionBanner />
      {companionEnabled && (
        <Suspense fallback={null}>
          <DesktopCompanion scope={String(user?.id ?? 'local')} indicators={indicators}
            projects={sidebarSharedProps.projects} names={notificationSessionNames} />
        </Suspense>
      )}
      {isSettingsRoute ? (
        <SettingsComponent
          onClose={onCloseSettings}
          projects={sidebarSharedProps.projects.map(normalizeProjectForSettings)}
          section={settingsSection}
        />
      ) : null}
      <div
        className={`app-shell min-h-0 flex-1 ${
          !isMobile && desktopSidebarOpen ? '' : 'sidebar-hidden'
        }${isSettingsRoute ? ' hidden' : ''}`}
        aria-hidden={isSettingsRoute}
      >
      {!isMobile ? (
        desktopSidebarOpen ? sidebar : null
      ) : (
        <div
          className={`fixed inset-0 z-50 flex transition-opacity duration-150 ease-out ${
            sidebarOpen ? 'visible opacity-100' : 'invisible opacity-0'
          }`}
        >
          <button
            type="button"
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            aria-label={t("uiText.closeSidebar")}
          />
          <div
            className={`relative h-full w-[85vw] max-w-sm transform transition-transform duration-150 ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {sidebar}
          </div>
        </div>
      )}

      <main
        onClickCapture={acknowledge}
        onKeyDownCapture={acknowledge}
        onInputCapture={acknowledge}
        onWheelCapture={acknowledge}
        onTouchMoveCapture={acknowledge}
        className="app-main flex min-h-0 min-w-0 flex-1 flex-col bg-white dark:bg-neutral-950"
      >
        <SkillConversationContext.Provider
          value={{ request: skillConversationRequest, consume: consumeSkillConversation }}
        >
          <MainArea
            filesOpenRequest={filesOpenRequest}
            onSkillsProjectChange={handleSkillsProjectChange}
            onUseSkill={handleUseSkill}
            workspaceUpload={workspaceUpload}
            projects={sidebarSharedProps.projects}
            selectedProject={selectedProject}
            selectedSession={selectedSession}
            activeTab={shellActiveTab}
            // The workspace stays mounted behind settings. Its availability
            // effects may reset a restored tab while projects load; they must
            // not navigate away from the visible settings page.
            setActiveTab={isSettingsRoute ? setActiveTab : handleSelectTab}
            ws={ws}
            sendMessage={sendMessage}
            isMobile={isMobile}
            onMenuClick={onMenuClick}
            isLoading={isLoadingProjects}
            onInputFocusChange={setIsInputFocused}
            onSessionActive={markSessionAsActive}
            onSessionInactive={handleSessionInactive}
            onSessionProcessing={markSessionAsProcessing}
            onSessionNotProcessing={markSessionAsNotProcessing}
            onSessionActivityBump={handleSessionActivityBump}
            processingSessions={processingSessions}
            waitingSessions={waitingSessions}
            unreadSessionIds={unreadSessionIds}
            onReplaceTemporarySession={handleReplaceTemporarySession}
            onNavigateToSession={(sid: string) => {
              setSelectedSession((prev) => prev?.id === sid ? prev : { id: sid } as ProjectSession);
              navigate(`/session/${sid}`);
            }}
            onStartNewSession={handleStartNewSession}
            onCreateProject={handleOpenNewProject}
            onSelectWorkspace={handleStartNewSession}
            onSelectSession={handleSelectSession}
            onShowSettings={onShowSettings}
            onSelectProjectByName={(name: string) => {
              const target = sidebarSharedProps.projects.find((p) => p.name === name);
              if (target) {
                setSelectedProject(target);
                setSelectedSession(null);
                setActiveTab('dashboard');
                navigate(`/p/${encodeURIComponent(target.name)}`);
              }
            }}
            isSidebarCollapsed={isMobile || !desktopSidebarOpen}
            onOpenSidebar={isMobile ? onMenuClick : onOpenDesktopSidebar}
            externalMessageUpdate={externalMessageUpdate}
            externalMessageUpdateTarget={externalMessageUpdateTarget}
            misroutedFileFromUrl={misroutedFileFromUrl}
            onMisroutedFileUrlHandled={handleMisroutedFileUrlHandled}
          />
        </SkillConversationContext.Provider>
      </main>
      </div>

      <GlobalSearchDialog projects={sidebarSharedProps.projects} onSelect={(result: GlobalSearchResult, query) => {
        const project = sidebarSharedProps.projects.find(item => item.name === result.project.name) || result.project;
        if (result.kind === 'files') {
          handleSelectProject(project);
          setActiveTab('files');
        } else if (result.sessionId) {
          handleSelectSession(project, result.sessionId, { id: result.sessionId, title: result.title, summary: result.title });
        }
        setSidebarOpen(false);
        globalSearch?.reveal(result, query);
      }} />

      {showNewProject
        ? ReactDOM.createPortal(
            <CreateWorkspaceModal
              onClose={handleCloseNewProject}
              onProjectCreated={handleProjectCreated}
            />,
            document.body,
          )
        : null}

	      {deleteTarget
	        ? ReactDOM.createPortal(
	            <DeleteProjectDialog
              project={deleteTarget}
              isDeleting={isDeletingProject}
              error={deleteError}
              onCancel={handleCancelDelete}
              onConfirm={handleConfirmDelete}
            />,
	            document.body,
	          )
	        : null}

	      {deleteSessionTarget
	        ? ReactDOM.createPortal(
	            <DeleteSessionDialog
	              target={deleteSessionTarget}
	              isDeleting={isDeletingSession}
	              error={deleteSessionError}
	              onCancel={handleCancelDeleteSession}
	              onConfirm={handleConfirmDeleteSession}
	            />,
	            document.body,
	          )
	        : null}
	    </div>
    </SessionViewReadyContext.Provider>
    </CronSidebarProvider>
	  );
	}

type DeleteProjectDialogProps = {
  project: Project;
  isDeleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

function DeleteProjectDialog({
  project,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: DeleteProjectDialogProps) {
  const sessionCount = project.sessions?.length ?? 0;
  const displayName = project.displayName || project.name;

  const { t } = useTranslation('common');
  return (
    <ConfirmDialog title={t('confirmDialog.deleteProjectTitle')} destructive busy={isDeleting} error={error}
      confirmLabel={t('confirmDialog.deleteProject')} onCancel={onCancel} onConfirm={onConfirm}>
      <p className="mb-3 break-all font-medium text-foreground">{displayName}</p>
      <p>{t('confirmDialog.deleteProjectBody')}</p>
      {sessionCount > 0 && <p className="mt-2">{t('confirmDialog.deleteSessions', { count: sessionCount })}</p>}
      <p className="mt-3 text-xs">{t('confirmDialog.keepFiles')}</p>
    </ConfirmDialog>
  );
}

type DeleteSessionDialogProps = {
  target: DeleteSessionTarget;
  isDeleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

function DeleteSessionDialog({
  target,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: DeleteSessionDialogProps) {
  const projectName = target.project.displayName || target.project.name;
  const sessionTitle = sessionDisplayTitle(target.session);

  const { t } = useTranslation('common');
  return (
    <ConfirmDialog title={t('confirmDialog.deleteSessionTitle')} destructive busy={isDeleting} error={error}
      confirmLabel={t('confirmDialog.deleteSession')} onCancel={onCancel} onConfirm={onConfirm}>
      <p className="mb-3 break-words font-medium text-foreground">{sessionTitle}</p>
      <p>{t('confirmDialog.deleteSessionBody', { project: projectName })}</p>
    </ConfirmDialog>
  );
}
