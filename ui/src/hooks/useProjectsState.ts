import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { api } from '../utils/api';
import { ProjectActivity } from './projectActivity';
import type {
  AppSocketMessage,
  AppTab,
  LoadingProgress,
  Project,
  ProjectSession,
  ProjectsUpdatedMessage,
  SessionMessagesUpdateTarget,
} from '../types/app';
import { isBackgroundTaskSession } from '../types/app';

type UseProjectsStateArgs = {
  sessionId?: string;
  navigate: NavigateFunction;
  isMobile: boolean;
  activeSessions: Set<string>;
  subscribe: (handler: (message: AppSocketMessage) => void) => () => void;
};

type FetchProjectsOptions = {
  showLoadingState?: boolean;
};

const PROJECT_SESSION_PREVIEW_LIMIT = 5;
const SESSION_PAGE_SIZE = 30;

const serialize = (value: unknown) => JSON.stringify(value ?? null);

function preserveSelectedSessionViewState(
  updatedSession: ProjectSession,
  selectedSession: ProjectSession,
): ProjectSession {
  const viewState: Partial<ProjectSession> = {};
  const preserveKeys: Array<keyof ProjectSession> = [
    'sessionKind',
    'parentSessionId',
    'relativeTranscriptPath',
    'transcriptKey',
    'taskId',
    'taskStatus',
    'outputFile',
    'isReadOnly',
    '__projectName',
  ];

  for (const key of preserveKeys) {
    if (selectedSession[key] !== undefined) {
      (viewState as Record<string, unknown>)[key] = selectedSession[key];
    }
  }

  return Object.keys(viewState).length > 0
    ? { ...updatedSession, ...viewState }
    : updatedSession;
}

export const projectsHaveChanges = (
  prevProjects: Project[],
  nextProjects: Project[],
  includeExternalSessions: boolean,
): boolean => {
  if (prevProjects.length !== nextProjects.length) {
    return true;
  }

  return nextProjects.some((nextProject, index) => {
    const prevProject = prevProjects[index];
    if (!prevProject) {
      return true;
    }

    const baseChanged =
      nextProject.name !== prevProject.name ||
      nextProject.displayName !== prevProject.displayName ||
      nextProject.executionHost !== prevProject.executionHost ||
      nextProject.remoteLabel !== prevProject.remoteLabel ||
      nextProject.fullPath !== prevProject.fullPath ||
      nextProject.lastActivity !== prevProject.lastActivity ||
      serialize(nextProject.sessionMeta) !== serialize(prevProject.sessionMeta) ||
      serialize(nextProject.sessions) !== serialize(prevProject.sessions) ||
      serialize(nextProject.taskmaster) !== serialize(prevProject.taskmaster);

    if (baseChanged) {
      return true;
    }

    if (!includeExternalSessions) {
      return false;
    }

    return false;
  });
};

const getProjectSessions = (project: Project): ProjectSession[] =>
  project.sessions ?? [];

// Local-only placeholders we prepend to a project's session list the moment
// the user submits a new-session message, so the sidebar reflects it without
// waiting for the server's debounced `projects_updated` round-trip. They are
// carried forward across `projects_updated` events (so an unrelated update
// fired between submit and chokidar can't flicker them away) and replaced
// in-place via `replaceOptimisticInProjects` once the real id arrives via
// `session_created`, or dropped via `dropOptimisticInProjects` on
// completion/abort if no real id was ever assigned.
const isTemporarySessionId = (id: unknown): boolean =>
  typeof id === 'string' && id.startsWith('new-session-');

// On Windows, session keys like `web:s_<uuid>` are sanitized to `web-s_<uuid>`
// for disk storage. Normalize to the disk form so that in-memory state
// (from session_created) matches server listings (from filenames).
const normalizeSessionId = (id: string): string => id.replace(/^web:s_/, 'web-s_');
const sessionTranscriptFilename = (id: string): string => `${normalizeSessionId(id)}.jsonl`;

export const preserveLoadedSessions = (prevProjects: Project[], nextProjects: Project[]): Project[] =>
  nextProjects.map((updated) => {
    const prev = prevProjects.find((p) => p.name === updated.name);
    if (!prev) return updated;
    const prevSessions = prev.sessions ?? [];
    const updatedSessions = updated.sessions ?? [];
    const updatedIds = new Set(updatedSessions.map((s) => normalizeSessionId(s.id)));
    // Carry forward any in-flight optimistic placeholders (`new-session-*`)
    // that the server payload doesn't yet know about. They're explicitly
    // dropped by `replaceOptimisticInProjects` / `dropOptimisticInProjects`
    // once the real session id arrives. Without this we'd flicker the
    // placeholder away on the first `projects_updated` that happens to fire
    // before the new file shows up in the server's session list (~300ms
    // chokidar debounce vs unbounded agent start latency).
    const optimisticToKeep = prevSessions.filter(
      (s) => isTemporarySessionId(s.id) && !updatedIds.has(normalizeSessionId(s.id)),
    );
    const prevRealSessions = prevSessions.filter((s) => !isTemporarySessionId(s.id));
    if (updated.sessionMeta?.hasMore === false || prevRealSessions.length <= updatedSessions.length) {
      if (optimisticToKeep.length === 0) return updated;
      return {
        ...updated,
        sessions: [...optimisticToKeep, ...updatedSessions],
      };
    }
    const merged = [
      ...optimisticToKeep,
      ...updatedSessions,
      ...prevRealSessions.filter((s) => !updatedIds.has(normalizeSessionId(s.id))),
    ];
    return {
      ...updated,
      sessions: merged,
      sessionMeta: {
        ...updated.sessionMeta,
        hasMore: prev.sessionMeta?.hasMore ?? updated.sessionMeta?.hasMore,
        total: prev.sessionMeta?.total ?? updated.sessionMeta?.total,
      },
    };
  });

/**
 * Merge a `projects_updated` payload into local state without spurious
 * reference churn. Returns `prevProjects` when nothing meaningful changed
 * so React can skip re-renders and effects won't re-fire on `projects`.
 */
export function applyProjectsSocketUpdate(
  prevProjects: Project[],
  updatedProjects: Project[],
): Project[] {
  if (prevProjects.length === 0) {
    return updatedProjects;
  }
  const merged = preserveLoadedSessions(prevProjects, updatedProjects);
  if (!projectsHaveChanges(prevProjects, merged, true)) {
    return prevProjects;
  }
  return merged;
}

const resetProjectSessionPreview = (project: Project): Project => {
  const sessions = project.sessions ?? [];
  if (sessions.length <= PROJECT_SESSION_PREVIEW_LIMIT) {
    return project;
  }

  const total =
    typeof project.sessionMeta?.total === 'number'
      ? project.sessionMeta.total
      : sessions.length;

  return {
    ...project,
    sessions: sessions.slice(0, PROJECT_SESSION_PREVIEW_LIMIT),
    sessionMeta: {
      ...(project.sessionMeta ?? {}),
      total,
      hasMore: total > PROJECT_SESSION_PREVIEW_LIMIT,
    },
  };
};

const isUpdateAdditive = (
  currentProjects: Project[],
  updatedProjects: Project[],
  selectedProject: Project | null,
  selectedSession: ProjectSession | null,
): boolean => {
  if (!selectedProject || !selectedSession) {
    return true;
  }

  const currentSelectedProject = currentProjects.find((project) => project.name === selectedProject.name);
  const updatedSelectedProject = updatedProjects.find((project) => project.name === selectedProject.name);

  if (!currentSelectedProject || !updatedSelectedProject) {
    return false;
  }

  const currentSelectedSession = getProjectSessions(currentSelectedProject).find(
    (session) => session.id === selectedSession.id,
  );
  const updatedSelectedSession = getProjectSessions(updatedSelectedProject).find(
    (session) => session.id === selectedSession.id,
  );

  if (!currentSelectedSession || !updatedSelectedSession) {
    return false;
  }

  return (
    currentSelectedSession.id === updatedSelectedSession.id &&
    currentSelectedSession.title === updatedSelectedSession.title &&
    currentSelectedSession.created_at === updatedSelectedSession.created_at &&
    currentSelectedSession.updated_at === updatedSelectedSession.updated_at
  );
};

const VALID_TABS: Set<string> = new Set([
  'home',
  'chat',
  'always-on',
  'files',
  'shell',
  'git',
  'tasks',
  'memory',
  'skills',
  'preview',
  'dashboard',
]);

const isValidTab = (tab: string): tab is AppTab => {
  return VALID_TABS.has(tab) || tab.startsWith('plugin:');
};

const readPersistedTab = (): AppTab => {
  try {
    const stored = localStorage.getItem('activeTab');
    if (stored === 'home') {
      return 'chat';
    }
    if (stored && isValidTab(stored)) {
      return stored as AppTab;
    }
  } catch {
    // localStorage unavailable
  }
  return 'chat';
};

export function useProjectsState({
  sessionId,
  navigate,
  isMobile,
  activeSessions,
  subscribe,
}: UseProjectsStateArgs) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedSession, setSelectedSession] = useState<ProjectSession | null>(null);
  const [draftSessionProjectName, setDraftSessionProjectName] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>(readPersistedTab);

  useEffect(() => {
    try {
      localStorage.setItem('activeTab', activeTab);
    } catch {
      // Silently ignore storage errors
    }
  }, [activeTab]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [projectsLoadError, setProjectsLoadError] = useState<string | null>(null);
  const [loadingProgress, setLoadingProgress] = useState<LoadingProgress | null>(null);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [externalMessageUpdate, setExternalMessageUpdate] = useState(0);
  const [externalMessageUpdateTarget, setExternalMessageUpdateTarget] = useState<SessionMessagesUpdateTarget | null>(null);

  const loadingProgressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track when a session was first selected so the projects_updated handler
  const prevTrackedSessionIdRef = useRef<string | null>(null);
  if (selectedSession?.id !== prevTrackedSessionIdRef.current) {
    prevTrackedSessionIdRef.current = selectedSession?.id ?? null;
  }

  // Mirror `projects` into a ref so async callbacks can read the latest list
  // without closing over stale state (e.g. loadMoreSessions early-bail check).
  const projectsRef = useRef<Project[]>([]);
  const projectListRevisionRef = useRef(0);
  const pendingCreatedProjectsRef = useRef(new Map<string, Project>());
  const activityRef = useRef(new ProjectActivity());
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  const deleteProjectSession = useCallback((projectName: string, sessionIdToDelete: string) => {
    const remove = activityRef.current.deleteSession(projectName, sessionIdToDelete);
    setProjects((prev) => prev.map(remove));
    setSelectedProject((prev) => prev ? remove(prev) : prev);
  }, []);

  const handleActivityMessage = useCallback((message: AppSocketMessage) => {
    if (message.type === 'session-deleted' && typeof message.projectName === 'string' && typeof message.sessionId === 'string') {
      deleteProjectSession(message.projectName, message.sessionId);
    }
    if (message.type === 'session-input-accepted' && typeof message.runId === 'string') {
      activityRef.current.acceptInput(message.runId);
    }
    if (message.kind === 'text' && message.role === 'user' && message.isSteer === true && typeof message.queueItemId === 'string') {
      activityRef.current.acceptInput(message.queueItemId);
    }
    if (message.type === 'session-input-removed' && typeof message.sessionId === 'string' && typeof message.itemId === 'string') {
      const rollback = activityRef.current.cancelInput(message.sessionId, message.itemId);
      setProjects((prev) => prev.map(rollback));
      setSelectedProject((prev) => prev ? rollback(prev) : prev);
    }
  }, [deleteProjectSession]);

  // A registration confirms only one project, not the rest of the list.
  // Accept useful pre-registration snapshots and retain only the new entries
  // they could not have observed. A scan started after registration is
  // authoritative again (including when a project has since been deleted).
  const retainPendingCreatedProjects = useCallback((snapshot: Project[], revision: number) => {
    const names = new Set(snapshot.map((project) => project.name));
    const current = new Map(projectsRef.current.map((project) => [project.name, project]));
    const missing: Project[] = [];
    for (const [name, created] of pendingCreatedProjectsRef.current) {
      if (revision >= (created.projectListRevision ?? 0)) {
        pendingCreatedProjectsRef.current.delete(name);
      } else if (!names.has(name)) {
        missing.push(current.get(name) ?? created);
      }
    }
    return missing.length > 0 ? [...missing, ...snapshot] : snapshot;
  }, []);

  const fetchProjects = useCallback(async ({ showLoadingState = true }: FetchProjectsOptions = {}) => {
    try {
      if (showLoadingState) {
        setIsLoadingProjects(true);
      }
      const response = await api.projects();
      const payload = await response.json().catch(() => null) as
        | Project[]
        | { error?: string | { message?: string } }
        | null;

      if (!response.ok) {
        const serverMessage = payload && !Array.isArray(payload)
          ? typeof payload.error === 'string'
            ? payload.error
            : payload.error?.message
          : null;
        throw new Error(serverMessage || `Unable to load projects (HTTP ${response.status}).`);
      }

      if (!Array.isArray(payload)) {
        throw new Error('Unable to load projects: the server returned an invalid response.');
      }
      const revision = Number(response.headers.get('X-Projects-Revision')) || 0;
      if (revision < projectListRevisionRef.current || (revision > 0 && revision === projectListRevisionRef.current)) {
        return projectsRef.current;
      }
      projectListRevisionRef.current = revision;
      const projectData = retainPendingCreatedProjects(activityRef.current.merge(payload, projectsRef.current), revision);

      setProjects((prevProjects) => {
        if (prevProjects.length === 0) {
          return projectData;
        }

        if (!projectsHaveChanges(prevProjects, projectData, true)) {
          return prevProjects;
        }

        return preserveLoadedSessions(prevProjects, projectData);
      });
      setProjectsLoadError(null);
      return projectData;
    } catch (error) {
      console.error('Error fetching projects:', error);
      setProjectsLoadError(error instanceof Error ? error.message : 'Unable to load projects.');
      return null;
    } finally {
      if (showLoadingState) {
        setIsLoadingProjects(false);
      }
    }
  }, [retainPendingCreatedProjects]);

  const refreshProjectsSilently = useCallback(async () => {
    // Keep chat view stable while still syncing sidebar/session metadata in background.
    await fetchProjects({ showLoadingState: false });
  }, [fetchProjects]);

  // Host edits refresh presentation without replacing the selected session or
  // its paginated history while a conversation is running.
  useEffect(() => {
    setSelectedProject(previous => {
      const updated = previous && projects.find(project => project.name === previous.name);
      if (!previous || !updated || (previous.executionHost === updated.executionHost && previous.remoteLabel === updated.remoteLabel)) return previous;
      return { ...previous, executionHost: updated.executionHost, remoteLabel: updated.remoteLabel };
    });
  }, [projects]);

  const addCreatedProject = useCallback((project: Project) => {
    const revision = Number(project.projectListRevision) || 0;
    if (revision > projectListRevisionRef.current) {
      pendingCreatedProjectsRef.current.set(project.name, {
        ...project, sessions: [], sessionMeta: { total: 0, hasMore: false },
      });
    }
    setProjects((previous) => {
      const existing = previous.find((item) => item.name === project.name);
      if (existing) {
        // Re-registering an existing workspace must keep its loaded sessions.
        return previous.map((item) => item === existing
          ? {
              ...item,
              ...project,
              sessions: item.sessions,
              sessionMeta: item.sessionMeta,
              lastActivity: item.lastActivity ?? project.lastActivity,
            }
          : item);
      }
      return [{ ...project, sessions: [], sessionMeta: { total: 0, hasMore: false } }, ...previous];
    });
    setProjectsLoadError(null);
  }, []);

  const openSettings = useCallback((tab = 'appearance') => {
    window.openSettings?.(tab);
  }, []);

  useEffect(() => {
    void fetchProjects();
  }, [fetchProjects]);

  // Auto-select the project when there is only one, so the user lands on the new session page
  useEffect(() => {
    if (!isLoadingProjects && projects.length === 1 && !selectedProject && !sessionId) {
      setSelectedProject(projects[0]);
    }
  }, [isLoadingProjects, projects, selectedProject, sessionId]);

  // Deliver every frame, including list updates followed by streaming events
  // in the same React batch. React state is the projection, not the event bus.
  useEffect(() => subscribe((message) => {
    handleActivityMessage(message);

    if (message.type === 'loading_progress') {
      if (loadingProgressTimeoutRef.current) {
        clearTimeout(loadingProgressTimeoutRef.current);
        loadingProgressTimeoutRef.current = null;
      }

      setLoadingProgress(message as LoadingProgress);

      if (message.phase === 'complete') {
        loadingProgressTimeoutRef.current = setTimeout(() => {
          setLoadingProgress(null);
          loadingProgressTimeoutRef.current = null;
        }, 500);
      }

      return;
    }

    if (message.type !== 'projects_updated') {
      return;
    }

    const projectsMessage = message as ProjectsUpdatedMessage;
    if (projectsMessage.changedFile && selectedSession && selectedProject) {
      const normalized = projectsMessage.changedFile.replace(/\\/g, '/');
      const projectPrefix = `${selectedProject.name}/`;
      const projectRelativeChanged = normalized.startsWith(projectPrefix)
        ? normalized.slice(projectPrefix.length)
        : '';
      const isSelectedBackgroundTranscriptChange =
        isBackgroundTaskSession(selectedSession) &&
        projectRelativeChanged === selectedSession.relativeTranscriptPath;
      const isMainSessionChange =
        !isBackgroundTaskSession(selectedSession) &&
        projectRelativeChanged === sessionTranscriptFilename(selectedSession.id);

      if (isMainSessionChange || isSelectedBackgroundTranscriptChange) {
        const isSessionActive = activeSessions.has(selectedSession.id);

        if (!isSessionActive) {
          setExternalMessageUpdateTarget({ projectName: selectedProject.name, sessionId: selectedSession.id,
            ...(selectedSession.relativeTranscriptPath ? { relativeTranscriptPath: selectedSession.relativeTranscriptPath } : {}) });
          setExternalMessageUpdate((prev) => prev + 1);
        }
      }
    }

    // Even an outdated list can carry a transcript-change notification that
    // was not part of the newer HTTP response. Only discard its list state.
    const revision = projectsMessage.projectListRevision ?? 0;
    if (revision < projectListRevisionRef.current || (revision > 0 && revision === projectListRevisionRef.current)) return;
    projectListRevisionRef.current = revision;

    const hasActiveSession =
      (selectedSession && activeSessions.has(selectedSession.id)) ||
      (activeSessions.size > 0 && Array.from(activeSessions).some((id) => id.startsWith('new-session-')));

    const updatedProjects = retainPendingCreatedProjects(
      activityRef.current.merge(projectsMessage.projects, projectsRef.current), revision,
    );

    // While a session is streaming we must NOT replace `selectedProject` /
    // `selectedSession` mid-flight (the chat pane and downstream hooks key
    // off the session reference and would re-load / re-render unexpectedly).
    // However, we DO still want the sidebar to reflect the new `updated_at`
    // / `lastActivity` for the streaming session — that's the whole point
    // of broadcasting `projects_updated`. The earlier implementation bailed
    // out of the entire handler here, which left the sidebar stale until
    // the user manually refreshed.
    const skipSelectedReplacement =
      hasActiveSession &&
      !isUpdateAdditive(
        projectsRef.current,
        updatedProjects,
        selectedProject,
        selectedSession,
      );

    setProjects((prevProjects) => applyProjectsSocketUpdate(prevProjects, updatedProjects));

    if (skipSelectedReplacement) {
      // Still sync display-only fields (title, summary) so the header
      // title updates immediately when aiTitle is written, without
      // triggering a full chat reload.
      if (selectedProject && selectedSession) {
        const updatedProject = updatedProjects.find(
          (p) => p.name === selectedProject.name,
        );
        const updatedSession = updatedProject
          ? getProjectSessions(updatedProject).find((s) => s.id === selectedSession.id)
          : undefined;
        if (updatedSession) {
          const displayKeys: Array<keyof ProjectSession> = ['title', 'summary', 'name'];
          const patch: Partial<ProjectSession> = {};
          for (const key of displayKeys) {
            if (updatedSession[key] !== undefined && updatedSession[key] !== selectedSession[key]) {
              (patch as Record<string, unknown>)[key] = updatedSession[key];
            }
          }
          if (Object.keys(patch).length > 0) {
            setSelectedSession({ ...selectedSession, ...patch });
          }
        }
      }
      return;
    }

    if (!selectedProject) {
      return;
    }

    const updatedSelectedProject = updatedProjects.find(
      (project) => project.name === selectedProject.name,
    );

    if (!updatedSelectedProject) {
      return;
    }

    if (serialize(updatedSelectedProject) !== serialize(selectedProject)) {
      setSelectedProject(updatedSelectedProject);
    }

    if (!selectedSession) {
      return;
    }

    const updatedSelectedSession = getProjectSessions(updatedSelectedProject).find(
      (session) => session.id === selectedSession.id,
    );

    if (!updatedSelectedSession) {
      // The session is absent from the truncated project list (only the
      // top-N sessions are included in projects_updated for performance).
      // This does NOT mean the session was deleted — it may simply be
      // older than the top-N cut-off, or the file watcher hasn't indexed
      // a brand-new session yet.
      //
      // Never clear selectedSession here. The only paths that should
      // clear it are explicit user actions: switching projects, starting
      // a new session, or deleting the session/project.
      return;
    }

    const normalizedUpdatedSelectedSession = preserveSelectedSessionViewState(
      updatedSelectedSession,
      selectedSession,
    );

    if (serialize(normalizedUpdatedSelectedSession) !== serialize(selectedSession)) {
      setSelectedSession(normalizedUpdatedSelectedSession);
    }
  }), [selectedProject, selectedSession, activeSessions, retainPendingCreatedProjects, subscribe, handleActivityMessage]);

  useEffect(() => {
    return () => {
      if (loadingProgressTimeoutRef.current) {
        clearTimeout(loadingProgressTimeoutRef.current);
        loadingProgressTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!sessionId || projects.length === 0) {
      return;
    }

    for (const project of projects) {
      const session = project.sessions?.find((s) => s.id === sessionId);
      if (session) {
        if (selectedProject?.name !== project.name) {
          setSelectedProject(project);
        }
        if (selectedSession?.id !== sessionId) {
          setSelectedSession(session);
        }
        return;
      }
    }
  }, [sessionId, projects, selectedProject?.name, selectedSession?.id]);

  const handleProjectSelect = useCallback(
    (project: Project) => {
      const previewProject = resetProjectSessionPreview(project);
      setSelectedProject(previewProject);
      setSelectedSession(null);
      setDraftSessionProjectName(null);
      setProjects((prevProjects) => prevProjects.map(resetProjectSessionPreview));
      navigate('/');

      if (isMobile) {
        setSidebarOpen(false);
      }
    },
    [isMobile, navigate],
  );

  const handleSessionSelect = useCallback(
    (session: ProjectSession) => {
      setDraftSessionProjectName(null);
      setSelectedSession(session);

      if (activeTab === 'tasks' || activeTab === 'preview') {
        setActiveTab('chat');
      }

      if (isMobile) {
        const sessionProjectName = session.__projectName;
        const currentProjectName = selectedProject?.name;

        if (sessionProjectName !== currentProjectName) {
          setSidebarOpen(false);
        }
      }

      navigate(`/session/${session.id}`);
    },
    [activeTab, isMobile, navigate, selectedProject?.name],
  );

  const handleNewSession = useCallback(
    (project: Project) => {
      setSelectedProject(project);
      setSelectedSession(null);
      setActiveTab('chat');
      setDraftSessionProjectName(project.name);
      navigate('/');

      if (isMobile) {
        setSidebarOpen(false);
      }
    },
    [isMobile, navigate],
  );

  const handleSessionDelete = useCallback(
    (sessionIdToDelete: string) => {
      const id = normalizeSessionId(sessionIdToDelete);
      if (selectedSession && normalizeSessionId(selectedSession.id) === id) {
        setSelectedSession(null);
        navigate('/');
      }
      // Use the same removal path as the server notification. If it already
      // removed the row, there is nothing left to decrement.
      const projectNames = new Set(projectsRef.current
        .filter((project) => project.sessions?.some((session) => normalizeSessionId(session.id) === id))
        .map((project) => project.name));
      if (selectedProject?.sessions?.some((session) => normalizeSessionId(session.id) === id)) {
        projectNames.add(selectedProject.name);
      }
      for (const projectName of projectNames) deleteProjectSession(projectName, sessionIdToDelete);
    },
    [navigate, selectedSession, selectedProject, deleteProjectSession],
  );

  // The /api/projects payload caps each project's sessions array at 5 for a
  // snappy first paint. Sidebar exposes a "Load more" affordance backed by
  // this action: it pages through /api/projects/:name/sessions?limit=&offset=
  // names so the button can render a loading state and reject re-entrancy.
  const loadingMoreSessionsRef = useRef<Set<string>>(new Set());
  const [loadingMoreProjectIds, setLoadingMoreProjectIds] = useState<Set<string>>(new Set());

  const setProjectLoading = useCallback((projectName: string, loading: boolean) => {
    if (loading) loadingMoreSessionsRef.current.add(projectName);
    else loadingMoreSessionsRef.current.delete(projectName);
    setLoadingMoreProjectIds(new Set(loadingMoreSessionsRef.current));
  }, []);

  const loadMoreSessions = useCallback(
    async (projectName: string) => {
      if (!projectName) return;
      if (loadingMoreSessionsRef.current.has(projectName)) return;

      const project = projectsRef.current.find((p) => p.name === projectName);
      if (!project) return;
      if (project.sessionMeta?.hasMore === false) return;

      const offset = (project.sessions ?? []).length;
      setProjectLoading(projectName, true);

      try {
        const response = await api.sessions(projectName, SESSION_PAGE_SIZE, offset);
        if (!response.ok) {
          throw new Error(`Failed to load sessions: ${response.status}`);
        }
        const data = (await response.json()) as {
          sessions?: ProjectSession[];
          hasMore?: boolean;
          total?: number;
        };
        const incoming = Array.isArray(data.sessions) ? data.sessions : [];

        const mergeSessions = (existing: ProjectSession[]): ProjectSession[] => {
          const seen = new Set(existing.map((s) => normalizeSessionId(s.id)));
          const merged = [...existing];
          for (const session of incoming) {
            if (!session?.id || seen.has(normalizeSessionId(session.id))) continue;
            seen.add(normalizeSessionId(session.id));
            merged.push(session);
          }
          return merged;
        };

        const applyToProject = (target: Project): Project => ({
          ...target,
          sessions: mergeSessions(target.sessions ?? []),
          sessionMeta: {
            ...(target.sessionMeta ?? {}),
            hasMore: Boolean(data.hasMore),
            total: typeof data.total === 'number' ? data.total : target.sessionMeta?.total,
          },
        });

        setProjects((prevProjects) =>
          prevProjects.map((p) => (p.name === projectName ? applyToProject(p) : p)),
        );

        setSelectedProject((prev) =>
          prev && prev.name === projectName ? applyToProject(prev) : prev,
        );
      } catch (error) {
        console.error('loadMoreSessions failed for project', projectName, error);
      } finally {
        setProjectLoading(projectName, false);
      }
    },
    [setProjectLoading],
  );

  const handleSidebarRefresh = useCallback(async () => {
    const freshProjects = await fetchProjects({ showLoadingState: false });
    if (!freshProjects) return;

    try {
      if (!selectedProject) {
        return;
      }

      const refreshedProject = freshProjects.find((project) => project.name === selectedProject.name);
      if (!refreshedProject) {
        return;
      }

      if (serialize(refreshedProject) !== serialize(selectedProject)) {
        setSelectedProject(refreshedProject);
      }

      if (!selectedSession) {
        return;
      }

      const refreshedSession = getProjectSessions(refreshedProject).find(
        (session) => session.id === selectedSession.id,
      );

      if (refreshedSession) {
        if (serialize(refreshedSession) !== serialize(selectedSession)) {
          setSelectedSession(refreshedSession);
        }
      }
    } catch (error) {
      console.error('Error refreshing sidebar:', error);
    }
  }, [fetchProjects, selectedProject, selectedSession]);

  const handleProjectDelete = useCallback(
    (projectName: string) => {
      pendingCreatedProjectsRef.current.delete(projectName);
      activityRef.current.remove(projectName);
      if (selectedProject?.name === projectName) {
        setSelectedProject(null);
        setSelectedSession(null);
        navigate('/');
      }

      setProjects((prevProjects) => prevProjects.filter((project) => project.name !== projectName));
    },
    [navigate, selectedProject?.name],
  );

  const handleDeselectProject = useCallback(() => {
    setSelectedProject(null);
    setSelectedSession(null);
    setDraftSessionProjectName(null);
    setProjects((prevProjects) => prevProjects.map(resetProjectSessionPreview));
    navigate('/');
  }, [navigate]);

  // Optimistic sidebar update for the moment a user submits a message.
  // We do NOT wait for the server's chokidar-debounced `projects_updated`
  // round-trip — instead we either bump the existing session's lastActivity
  // (so "sort by date" reorders immediately) or prepend a placeholder
  // entry for a brand-new session. Keep the local activity until the server
  // catches up; failed sends roll back only their own unconfirmed activity.
  const bumpSessionActivity = useCallback(
    (projectName: string, sessionId: string, optimisticTitle?: string, inputId?: string) => {
      if (!projectName || !sessionId) return;
      const project = projectsRef.current.find((item) => item.name === projectName);
      if (!project) return;
      const at = Date.now();
      const now = new Date(at).toISOString();
      const activity = activityRef.current.begin(project, sessionId, at, inputId);

      const apply = (project: Project): Project => {
        if (project.name !== projectName) return project;
        const sessions = project.sessions ?? [];
        const idx = sessions.findIndex((s) => s.id === sessionId);

        if (idx >= 0) {
          const bumped: ProjectSession = {
            ...sessions[idx],
            updated_at: now,
            lastActivity: now,
          };
          const reordered = [bumped, ...sessions.slice(0, idx), ...sessions.slice(idx + 1)];
          return { ...project, lastActivity: now, sessions: reordered };
        }

        const trimmedTitle = (optimisticTitle ?? '').replace(/\s+/g, ' ').trim();
        const placeholder: ProjectSession = {
          id: sessionId,
          title: trimmedTitle ? trimmedTitle.slice(0, 80) : 'New session',
          created_at: now,
          updated_at: now,
          lastActivity: now,
          messageCount: 0,
          __projectName: projectName,
        };
        return {
          ...project,
          lastActivity: now,
          sessions: [placeholder, ...sessions],
          sessionMeta: {
            ...(project.sessionMeta ?? {}),
            total:
              typeof project.sessionMeta?.total === 'number'
                ? project.sessionMeta.total + 1
                : project.sessionMeta?.total,
          },
        };
      };

      setProjects((prev) => prev.map(apply));
      setSelectedProject((prev) => (prev && prev.name === projectName ? apply(prev) : prev));
      return () => {
        const rollback = activityRef.current.cancel(activity);
        if (!rollback) return;
        setProjects((prev) => prev.map(rollback));
        setSelectedProject((prev) => prev ? rollback(prev) : prev);
      };
    },
    [],
  );

  // Swap a `new-session-*` placeholder for the real id the server just
  // assigned (fired on `session_created`). We replace in-place so the row
  // doesn't flicker, and dedupe if `projects_updated` already brought the
  // real session in.
  const replaceOptimisticInProjects = useCallback((realSessionId: string) => {
    if (!realSessionId || isTemporarySessionId(realSessionId)) return;
    activityRef.current.replaceTemporarySession(realSessionId);
    const apply = (project: Project): Project => {
      const sessions = project.sessions ?? [];
      const tempIdx = sessions.findIndex((s) => isTemporarySessionId(s.id));
      if (tempIdx < 0) return project;
      const realExists = sessions.some((s) => s.id === realSessionId);
      if (realExists) {
        return {
          ...project,
          sessions: sessions.filter((s) => !isTemporarySessionId(s.id)),
        };
      }
      const replaced: ProjectSession = { ...sessions[tempIdx], id: realSessionId };
      return {
        ...project,
        sessions: sessions.map((s, i) => (i === tempIdx ? replaced : s)),
      };
    };
    setProjects((prev) => prev.map(apply));
    setSelectedProject((prev) => (prev ? apply(prev) : prev));
  }, []);

  // Roll back an unaccepted startup even after session_created assigned its
  // real ID. Accepted inputs and queued messages survive normal inactivity.
  const dropOptimisticInProjects = useCallback((sessionId: string) => {
    if (!sessionId) return;
    const rollback = activityRef.current.cancelSession(sessionId);
    const apply = (project: Project): Project => {
      project = rollback(project);
      const sessions = project.sessions ?? [];
      if (!isTemporarySessionId(sessionId) || !sessions.some((s) => s.id === sessionId)) return project;
      return {
        ...project,
        sessions: sessions.filter((s) => s.id !== sessionId),
      };
    };
    setProjects((prev) => prev.map(apply));
    setSelectedProject((prev) => (prev ? apply(prev) : prev));
  }, []);

  const handleResetProjectSessionPreview = useCallback((projectName: string) => {
    setProjects((prevProjects) =>
      prevProjects.map((project) =>
        project.name === projectName ? resetProjectSessionPreview(project) : project,
      ),
    );
    setSelectedProject((prev) =>
      prev?.name === projectName ? resetProjectSessionPreview(prev) : prev,
    );
  }, []);

  const sidebarSharedProps = useMemo(
    () => ({
      projects,
      selectedProject,
      selectedSession,
      onProjectSelect: handleProjectSelect,
      onSessionSelect: handleSessionSelect,
      onNewSession: handleNewSession,
      onSessionDelete: handleSessionDelete,
      onProjectDelete: handleProjectDelete,
      isLoading: isLoadingProjects,
      loadError: projectsLoadError,
      onRetryLoad: () => {
        void fetchProjects();
      },
      loadingProgress,
      onRefresh: handleSidebarRefresh,
      onShowSettings: openSettings,
      isMobile,
    }),
    [
      handleNewSession,
      handleProjectDelete,
      handleProjectSelect,
      handleSessionDelete,
      handleSessionSelect,
      handleSidebarRefresh,
      fetchProjects,
      isLoadingProjects,
      isMobile,
      loadingProgress,
      projects,
      projectsLoadError,
      selectedProject,
      selectedSession,
      openSettings,
    ],
  );

  return {
    projects,
    selectedProject,
    selectedSession,
    activeTab,
    sidebarOpen,
    isLoadingProjects,
    projectsLoadError,
    loadingProgress,
    isInputFocused,
    externalMessageUpdate,
    externalMessageUpdateTarget,
    setActiveTab,
    setSelectedSession,
    setSidebarOpen,
    setIsInputFocused,
    openSettings,
    fetchProjects,
    refreshProjectsSilently,
    addCreatedProject,
    sidebarSharedProps,
    handleProjectSelect,
    handleSessionSelect,
    handleNewSession,
    handleSessionDelete,
    handleProjectDelete,
    handleDeselectProject,
    handleResetProjectSessionPreview,
    setSelectedProject,
    draftSessionProjectName,
    handleSidebarRefresh,
    loadMoreSessions,
    loadingMoreProjectIds,
    bumpSessionActivity,
    replaceOptimisticInProjects,
    dropOptimisticInProjects,
  };
}
