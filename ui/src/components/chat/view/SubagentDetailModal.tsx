import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, Loader2 } from 'lucide-react';
import type { ChatMessage } from '../types/types';
import type { Project, SessionProvider } from '../../../types/app';
import SubagentDetailMessageFlow from './SubagentDetailMessageFlow';

type DiffLine = { type: string; content: string; lineNum: number };

import type { CollaborationTaskView } from '../../../../../src/agent/collaboration/presentation';

interface SubagentDetailModalProps {
  worker?: CollaborationTaskView;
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
  subagentId, worker,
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
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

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

  const modal = (
    <div
      ref={overlayRef}
      data-modal-overlay
      className={worker ? "pointer-events-none fixed inset-0 z-[10000] flex justify-end" : "fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"}
      onClick={handleOverlayClick}
    >
      <div role="dialog" aria-label={worker?.description ?? t('subagent.detailTitle')} className={'relative flex w-full flex-col overflow-hidden border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900 ' + (worker ? 'pointer-events-auto h-full sm:max-w-[min(52vw,780px)]' : 'max-h-[80vh] max-w-3xl rounded-xl')}>
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-200 px-6 py-3 dark:border-neutral-700">
          <h2 className="text-sm font-semibold text-neutral-800 dark:text-neutral-100">
            {worker?.phase ? t('collaboration.phase.' + worker.phase) : t('subagent.detailTitle')}
            <span className="ml-2 font-mono text-xs text-neutral-400 dark:text-neutral-500">
              {worker?.model ?? subagentId.slice(0, 8)}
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
