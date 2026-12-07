import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, Loader2 } from 'lucide-react';
import type { ChatMessage } from '../types/types';
import type { Project, SessionProvider } from '../../../types/app';
import { WorkflowPanel, WorkerStatus } from './WorkflowDelegations';
import SubagentDetailMessageFlow from './SubagentDetailMessageFlow';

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
  selectedProject,
  createDiff,
  onFileOpen,
  showThinking = true,
  isRunning = false,
  onClose,
}: SubagentDetailModalProps) {
  const { t } = useTranslation('chat');
  const overlayRef = useRef<HTMLDivElement>(null);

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
  if (isLoading && messages.length === 0) {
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
  } else if (messages.length === 0) {
    content = (
      <div className="px-6 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
        {t('subagent.noMessages')}
      </div>
    );
  } else {
    content = (
      <SubagentDetailMessageFlow
        key={subagentId}
        messages={messages}
        provider={provider}
        selectedProject={selectedProject}
        createDiff={createDiff}
        onFileOpen={onFileOpen}
        showThinking={showThinking}
        isRunning={isRunning}
      />
    );
  }

  if (worker) return <WorkflowPanel title={t('collaboration.workerRecord')} closeLabel={closeLabel ?? t('collaboration.backChat')} onClose={onClose}>
    <div className="shrink-0 overflow-y-auto border-b border-neutral-200 px-4 py-3 text-xs dark:border-neutral-700 max-h-[35%]">
      <div className="flex flex-wrap items-center gap-2"><strong>{t('collaboration.phase.' + (worker.phase ?? 'direct'))}</strong><WorkerStatus task={worker} />
        <span className="text-neutral-500 dark:text-neutral-400">{worker.model}</span></div>
      <p className="mt-2 break-words text-sm">{worker.description}</p>
      {worker.role === 'cloud' && (worker.materials.length || worker.sent) ? <p className="mt-1 break-all">{worker.materials.length
        ? t('collaboration.materials') + ' · ' + worker.materials.join(' · ') : t('collaboration.instructionsOnly')}</p> : null}
      {worker.files.length > 0 && <p className="mt-1 break-all">{t(worker.state === 'accepted' && (worker.phase === 'direct' || worker.phase === 'integrate') ? 'collaboration.published' : 'collaboration.staged')} · {worker.files.join(' · ')}</p>}
      {worker.report && <details className="mt-2"><summary className="cursor-pointer">{t('collaboration.workerReport')}</summary><p className="mt-1 whitespace-pre-wrap break-words">{worker.report}</p></details>}
    </div>
    <div className="relative flex min-h-0 flex-1 flex-col">{content}</div>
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
