import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Folder, MessageSquare, X, Loader2 } from 'lucide-react';
import type { ChatMessage } from '../types/types';
import type { Project, ProjectSession, SessionProvider } from '../../../types/app';
import { WorkflowPanel, WorkerStatus } from './WorkflowDelegations';
import SubagentDetailMessageFlow from './SubagentDetailMessageFlow';
import { WorkerFiles, workerFileGroups } from './WorkerFiles';

type DiffLine = { type: string; content: string; lineNum: number };

import type { CollaborationTaskView } from '../../../../../src/agent/collaboration/presentation';

interface SubagentDetailModalProps {
  worker?: CollaborationTaskView;
  closeLabel?: string;
  subagentId: string;
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  provider: SessionProvider;
  selectedProject: Project | null;
  session?: ProjectSession | null;
  onProjectFile?: (path: string) => void;
  createDiff: (oldStr: string, newStr: string) => DiffLine[];
  onFileOpen?: (filePath: string, diffInfo?: unknown) => void;
  showThinking?: boolean;
  isRunning?: boolean;
  onClose: () => void;
}

export default function SubagentDetailModal({
  subagentId, worker, closeLabel,
  messages,
  isLoading,
  error,
  provider,
  selectedProject, session, onProjectFile,
  createDiff,
  onFileOpen,
  showThinking = true,
  isRunning = false,
  onClose,
}: SubagentDetailModalProps) {
  const { t } = useTranslation('chat');
  const overlayRef = useRef<HTMLDivElement>(null);
  const [filesOpen, setFilesOpen] = useState(false);
  const groups = useMemo(() => worker ? workerFileGroups(worker) : [], [worker]);
  const fileCount = new Set(groups.flatMap(group => group.paths)).size;
  const showFiles = filesOpen && fileCount > 0;
  const conversation = useMemo(() => {
    if (!worker) return messages;
    const rows = [...messages];
    // A queued worker or an older Gateway may provide only the task snapshot.
    if (rows[0]?.type !== 'user' && worker.description) {
      rows.unshift({ id: worker.id + '-assignment', type: 'user', content: worker.description,
        timestamp: messages[0]?.timestamp ?? '' });
    }
    if (!isLoading && !error && worker.report && messages.every(message => message.type === 'user')) {
      rows.push({ id: worker.id + '-report', type: 'assistant', content: worker.report,
        timestamp: messages.at(-1)?.timestamp ?? '' });
    }
    return rows;
  }, [worker, messages, isLoading, error]);

  useEffect(() => {
    if (worker) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose, worker]);

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === overlayRef.current) onClose();
  };

  let content: ReactNode;
  if (isLoading && conversation.length === 0) {
    content = (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
      </div>
    );
  } else if (error && messages.length === 0) {
    content = (
      <div className="px-6 py-12 text-center text-sm text-red-500">
        {t('subagent.loadError', { error })}
      </div>
    );
  } else if (conversation.length === 0) {
    content = (
      <div className="px-6 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
        {t('subagent.noMessages')}
      </div>
    );
  } else {
    content = (
      <SubagentDetailMessageFlow
        key={subagentId}
        messages={conversation}
        provider={provider}
        selectedProject={selectedProject}
        createDiff={createDiff}
        onFileOpen={onFileOpen}
        showThinking={showThinking}
        isRunning={isRunning}
      />
    );
  }

  if (worker) return <WorkflowPanel title={t('collaboration.workerRecord')} closeLabel={closeLabel ?? t('collaboration.backChat')} onClose={onClose}
    action={fileCount > 0 && <button type="button" aria-pressed={showFiles} onClick={() => setFilesOpen(!showFiles)}
      className="inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800">
      {showFiles ? <MessageSquare size={14} /> : <Folder size={14} />}
      {showFiles ? t('collaboration.workerChat') : t('collaboration.filesCount', { count: fileCount })}
    </button>}>
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-neutral-200 px-4 py-2 text-xs dark:border-neutral-700">
      <strong>{t('collaboration.phase.' + (worker.phase ?? 'direct'))}</strong>
      <WorkerStatus task={worker} />
      <span className="text-neutral-500 dark:text-neutral-400">{worker.model}</span>
    </div>
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div aria-hidden={showFiles || undefined} className={'flex min-h-0 flex-1 flex-col' + (showFiles ? ' invisible' : '')}>{content}</div>
      {showFiles && <WorkerFiles worker={worker} groups={groups} session={session}
        projectPath={selectedProject?.fullPath || selectedProject?.path}
        onProjectFile={onProjectFile && (path => {
          const cwd = worker.publishedRoot || session?.cwd;
          onProjectFile(cwd ? cwd.replace(/[\\/]$/, '') + '/' + path : path);
        })} />}
    </div>
  </WorkflowPanel>;

  const modal = (
    <div
      ref={overlayRef}
      data-modal-overlay
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={handleOverlayClick}
    >
      <div role="dialog" aria-label={t('subagent.detailTitle')} className="relative flex w-full max-h-[80vh] max-w-3xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-200 px-6 py-3 dark:border-neutral-700">
          <h2 className="text-sm font-semibold text-neutral-800 dark:text-neutral-100">
            {t('subagent.detailTitle')}
            <span className="ml-2 font-mono text-xs text-neutral-400 dark:text-neutral-500">
              {subagentId.slice(0, 8)}
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600 dark:hover:bg-neutral-800 dark:hover:text-neutral-300"
            aria-label={t('common:uiText.close')}
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Content */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          {content}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modal;
  }

  return createPortal(modal, document.body);
}
