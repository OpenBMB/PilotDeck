import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { authenticatedFetch } from '../../utils/api';
import type { Project, ProjectSession } from '../../types/app';
import type { CheckpointSummary, RestorePlan, RestoreOperation, CheckpointRequest } from '../../../../src/session/checkpoints/types';
import { reviewMessage } from './reviewMessage';

export type { CheckpointSummary, RestorePlan, RestoreOperation };
export type ReviewTab = 'changes' | 'checkpoints' | 'git';
export type ReviewOpenRequest = { tab: ReviewTab; sequence: number };
export type OperationSummary = Pick<RestoreOperation, 'id' | 'status' | 'applied' | 'skipped' | 'createdAt' | 'mode' | 'checkpointId' | 'undoOf'>;
type ReviewData = { checkpoints: CheckpointSummary[]; sessionChanges: CheckpointSummary['changes']; sessionRevision?: string; operations: OperationSummary[]; busy: boolean; busyReason?: string };
export type GitEntry = { path: string; originalPath?: string; indexStatus: string; worktreeStatus: string; staged: boolean; unstaged: boolean; untracked: boolean; conflicted: boolean };
export type GitStatus = { branch?: string; hasCommits?: boolean; isRepository?: boolean; code?: string; repositoryRoot?: string; indexTree?: string; fileFingerprints?: Record<string, string>; entries?: GitEntry[]; error?: string };
type ContextValue = {
  project: Project | null; sessionId: string | null; running: boolean; readOnly: boolean;
  panelOpen: boolean; tab: ReviewTab; checkpointId: string | null; filePath: string | null;
  data: ReviewData; git: GitStatus | null; error: string | null; loading: boolean;
  scope: 'turn' | 'session'; setScope: (scope: 'turn' | 'session') => void;
  bind: (project: Project | null, sessionId: string | null, running: boolean, readOnly: boolean) => void;
  open: (tab?: ReviewTab, checkpointId?: string, filePath?: string) => void;
  close: () => void; refresh: () => Promise<void>; refreshGit: () => Promise<void>;
  request: <T>(action: CheckpointRequest['action'], options?: Partial<CheckpointRequest>) => Promise<T>;
  preview: (id: string, scope?: CheckpointRequest['scope'], mode?: RestorePlan['mode']) => Promise<void>;
  undo: (id: string) => Promise<void>; plan: RestorePlan | null; cancelPreview: () => void;
  restore: (paths: string[]) => Promise<void>; restoring: boolean;
};
const Context = createContext<ContextValue | null>(null);
const EMPTY: ReviewData = { checkpoints: [], sessionChanges: [], operations: [], busy: false };
export const REVIEW_RESTORED_EVENT = 'pilotdeck:files-restored';
export type ReviewRestoredDetail = {
  sessionId: string;
  mode: RestorePlan['mode'];
  projectName: string;
  projectPath: string;
};

export async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok || body.error) throw new Error(typeof body.error === 'string' ? body.error : body.error?.message || 'review.failed');
  return body as T;
}

export function ChatReviewProvider({ project: initialProject, session, openGit = false, openRequest, onOpen, children }: {
  project: Project | null; session: ProjectSession | null; openGit?: boolean; openRequest?: ReviewOpenRequest; onOpen: () => void; children: ReactNode;
}) {
  const { t } = useTranslation('chat', { keyPrefix: 'review' });
  const [binding, setBinding] = useState({ project: initialProject, sessionId: session?.id ?? null, running: false, readOnly: false });
  const { project, sessionId, running, readOnly } = binding;
  const [panelOpen, setPanelOpen] = useState(false), [tab, setTab] = useState<ReviewTab>('changes');
  const [checkpointId, setCheckpointId] = useState<string | null>(null), [filePath, setFilePath] = useState<string | null>(null);
  const [scope, setScopeState] = useState<'turn' | 'session'>('turn');
  const [data, setData] = useState<ReviewData>(EMPTY), [git, setGit] = useState<GitStatus | null>(null);
  const [loading, setLoading] = useState(false), [listError, setListError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const failure = actionError ?? listError;
  const error = failure && reviewMessage(failure, t);
  const localizedData = useMemo(() => data.busyReason
    ? { ...data, busyReason: reviewMessage(data.busyReason, t) }
    : data, [data, t]);
  const [plan, setPlan] = useState<RestorePlan | null>(null), [restoring, setRestoring] = useState(false);
  const generation = useRef(0), gitGeneration = useRef(0), previewGeneration = useRef(0);
  const handledOpenRequest = useRef<ReviewOpenRequest>();
  // Keep a distinct lifetime when returning to the same project and session.
  const projectName = project?.name, projectPath = project?.fullPath || project?.path;
  const bindingKey = useMemo(() => ({ projectName, projectPath, sessionId }), [projectName, projectPath, sessionId]);
  const activeKey = useRef(bindingKey);
  activeKey.current = bindingKey;
  const bind = useCallback((nextProject: Project | null, id: string | null, active: boolean, immutable: boolean) => {
    setBinding(previous => previous.project === nextProject && previous.sessionId === id && previous.running === active && previous.readOnly === immutable ? previous : { project: nextProject, sessionId: id, running: active, readOnly: immutable });
  }, []);
  const request = useCallback(async <T,>(action: CheckpointRequest['action'], options: Partial<CheckpointRequest> = {}): Promise<T> => {
    if (!projectName || !sessionId) throw new Error('review.selectProject');
    return readJson<T>(await authenticatedFetch('/api/checkpoints', { method: 'POST', suppressServerErrorToast: true,
      body: JSON.stringify({ ...options, action, project: projectName, sessionId }) }));
  }, [projectName, sessionId]);
  const refresh = useCallback(async () => {
    if (!projectName || !sessionId || bindingKey !== activeKey.current) return;
    const sequence = ++generation.current, key = bindingKey;
    setLoading(true);
    try { const result = await request<ReviewData>('list'); if (sequence === generation.current && key === activeKey.current) { setData(result); setListError(null); } }
    catch (failure) { if (sequence === generation.current && key === activeKey.current) setListError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (sequence === generation.current && key === activeKey.current) setLoading(false); }
  }, [projectName, sessionId, bindingKey, request]);
  const refreshGit = useCallback(async () => {
    if (!projectName || bindingKey !== activeKey.current) return;
    const sequence = ++gitGeneration.current, key = bindingKey;
    try {
      const response = await authenticatedFetch(`/api/git/status?project=${encodeURIComponent(projectName)}`, { suppressServerErrorToast: true });
      const status = await response.json() as GitStatus;
      if (sequence === gitGeneration.current && key === activeKey.current) setGit(status);
    } catch { if (sequence === gitGeneration.current && key === activeKey.current) setGit({ error: 'review.git.readError' }); }
  }, [projectName, bindingKey]);
  const cancelPreview = useCallback(() => {
    previewGeneration.current++;
    setPlan(null);
    setActionError(null);
  }, []);
  const setScope = useCallback((next: 'turn' | 'session') => {
    if (next === scope) return;
    cancelPreview();
    setScopeState(next);
  }, [scope, cancelPreview]);
  const open = useCallback((nextTab: ReviewTab = 'changes', id?: string, relative?: string) => {
    // Invalidate the old selection synchronously. A turn card may immediately
    // request a preview for the new selection in the same click handler.
    if (nextTab !== tab || (id && (id !== checkpointId || scope !== 'turn'))) cancelPreview();
    onOpen(); setTab(nextTab); setPanelOpen(true);
    if (id) { setCheckpointId(id); setScopeState('turn'); }
    if (relative) setFilePath(relative); else if (id) setFilePath(null);
  }, [onOpen, tab, checkpointId, scope, cancelPreview]);
  const previousOpenGit = useRef(false);
  useEffect(() => {
    if (openGit && !previousOpenGit.current) open('git');
    previousOpenGit.current = openGit;
  }, [openGit, open]);
  useEffect(() => {
    if (!openRequest || handledOpenRequest.current === openRequest) return;
    handledOpenRequest.current = openRequest;
    open(openRequest.tab);
  }, [openRequest, open]);
  useEffect(() => {
    generation.current++; gitGeneration.current++;
    setLoading(false); setData(EMPTY); setGit(null); setListError(null); cancelPreview();
    setCheckpointId(null); setFilePath(null); setScopeState('turn');
  }, [bindingKey, cancelPreview]);
  useEffect(() => { void refresh(); }, [refresh, running]);
  const gitOpen = panelOpen && tab === 'git';
  useEffect(() => {
    if (gitOpen) void refreshGit();
    else {
      gitGeneration.current++;
      setGit(null);
    }
  }, [gitOpen, refreshGit, running]);
  useEffect(() => {
    if (!running && !panelOpen) return undefined;
    const timer = window.setInterval(() => { void refresh(); if (panelOpen && tab === 'git') void refreshGit(); }, 5000);
    return () => window.clearInterval(timer);
  }, [running, panelOpen, tab, refresh, refreshGit]);
  const loadPlan = useCallback(async (action: 'preview' | 'undo', options: Partial<CheckpointRequest>) => {
    const sequence = ++previewGeneration.current;
    const current = () => sequence === previewGeneration.current && bindingKey === activeKey.current;
    setActionError(null);
    try {
      const next = await request<RestorePlan>(action, options);
      if (current()) setPlan(next);
    } catch (failure) {
      if (current()) setActionError(failure instanceof Error ? failure.message : String(failure));
    }
  }, [request, bindingKey]);
  const preview = useCallback((id: string, restoreScope: CheckpointRequest['scope'] = 'turn', mode: RestorePlan['mode'] = 'files') =>
    loadPlan('preview', { checkpointId: id, scope: restoreScope, mode }), [loadPlan]);
  const undo = useCallback((id: string) => loadPlan('undo', { operationId: id }), [loadPlan]);
  const restore = useCallback(async (paths: string[]) => {
    if (!plan || !project || !sessionId || restoring) return;
    setRestoring(true); setActionError(null);
    try {
      await request<RestoreOperation>('restore', { planId: plan.id, paths });
      window.dispatchEvent(new CustomEvent<ReviewRestoredDetail>(REVIEW_RESTORED_EVENT, {
        detail: { sessionId, mode: plan.mode, projectName: project.name, projectPath: project.fullPath || project.path || project.name },
      }));
      if (bindingKey === activeKey.current) {
        cancelPreview(); await refresh(); if (gitOpen) await refreshGit();
      }
    } catch (failure) {
      if (bindingKey === activeKey.current) {
        setActionError(failure instanceof Error ? failure.message : String(failure));
        await refresh();
      }
    } finally { setRestoring(false); }
  }, [plan, project, restoring, request, refresh, refreshGit, sessionId, bindingKey, cancelPreview, gitOpen]);
  const value = useMemo<ContextValue>(() => ({ project, sessionId, running, readOnly, panelOpen, tab, checkpointId, filePath, data: localizedData, git, error, loading, scope, setScope,
    bind, open, close: () => { setPanelOpen(false); cancelPreview(); }, refresh, refreshGit, request, preview, undo, plan, cancelPreview, restore, restoring }),
  [project, sessionId, running, readOnly, panelOpen, tab, checkpointId, filePath, localizedData, git, error, loading, scope, setScope, bind, open, refresh, refreshGit, request, preview, undo, plan, cancelPreview, restore, restoring]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useChatReview() { return useContext(Context); }

export function activeRestoration(operations: OperationSummary[], checkpointId?: string) {
  const restoration = operations.filter(item => !item.undoOf && item.checkpointId === checkpointId && item.status === 'complete').at(-1);
  return restoration && !operations.some(item => item.undoOf === restoration.id && item.status === 'complete') ? restoration : null;
}
