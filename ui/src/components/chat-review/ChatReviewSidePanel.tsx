import { useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Files, GitBranch, History, RefreshCw } from 'lucide-react';
import ToolSidePanel from '../main-content/view/subcomponents/ToolSidePanel';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useChatReview, type RestorePlan } from './ChatReviewContext';
import GitReviewTab from './GitReviewTab';
import ChangesReviewTab from './ChangesReviewTab';
import CheckpointHistoryTab from './CheckpointHistoryTab';
import { isInternalReviewPath, visibleReviewFiles } from './reviewFiles';

function RestoreDialog({ plan }: { plan: RestorePlan }) {
  const { t } = useTranslation('chat', { keyPrefix: 'review' });
  const review = useChatReview()!;
  const [selected, setSelected] = useState(plan.files.filter(file => file.status === 'ready').map(file => file.path));
  const [switching, setSwitching] = useState(false);
  const checkpoint = review.data.checkpoints.find(item => item.id === plan.checkpointId);
  const root = review.project?.fullPath || review.project?.path;
  const visibleFiles = visibleReviewFiles(plan.files, root);
  const internalFiles = plan.files.filter(file => isInternalReviewPath(file.path, root));
  const readyInternalPaths = internalFiles.filter(file => file.status === 'ready').map(file => file.path);
  const selectedVisibleCount = visibleFiles.filter(file => selected.includes(file.path)).length;
  const internalLabel = plan.undoOf ? t('restore.includeInternal') : t('restore.revertInternal');
  let confirmLabel = t('restore.confirm', { count: selectedVisibleCount });
  if (plan.mode === 'conversation' || (plan.mode === 'both' && !selected.length)) {
    confirmLabel = t('restore.confirmConversation');
  } else if (!selectedVisibleCount && selected.length) {
    confirmLabel = t(plan.undoOf ? 'restore.confirmInternal' : 'restore.confirmRevertInternal');
  }
  const modeLabel = plan.mode === 'files' ? t('restore.files') : plan.mode === 'both' ? t('restore.both') : t('restore.conversation');
  return <ConfirmDialog title={t('restore.title')} confirmLabel={confirmLabel} busy={review.restoring || switching} disabled={plan.mode === 'files' && selected.length === 0} error={review.error} onCancel={review.cancelPreview} onConfirm={() => void review.restore(selected)}>
    <p>{t('restore.note')}</p>
    {checkpoint?.phase === 'after' ? <label className="my-3 block">{t('restore.mode')}<select aria-label={t('restore.mode')} value={plan.mode} disabled={review.restoring || switching} onChange={async event => { setSwitching(true); await review.preview(plan.checkpointId, plan.scope ?? 'turn', event.target.value as RestorePlan['mode']); setSwitching(false); }} className="mt-1 w-full rounded-md border border-border bg-background py-2 pl-2 pr-10 text-foreground"><option value="files">{t('restore.keepConversation')}</option><option value="both">{t('restore.both')}</option><option value="conversation">{t('restore.keepFiles')}</option></select></label> : <p className="my-3">{modeLabel}</p>}
    {plan.mode !== 'conversation' && <div className="space-y-2">{visibleFiles.map(file => <label key={file.path} className="flex items-start gap-2 rounded-md bg-muted/50 p-2"><input type="checkbox" checked={selected.includes(file.path)} disabled={file.status !== 'ready' || review.restoring} onChange={event => setSelected(previous => event.target.checked ? [...previous, file.path] : previous.filter(path => path !== file.path))} className="mt-1" /><span className="min-w-0"><span className="break-all font-mono text-xs">{file.path}</span><span className="mt-1 block text-xs">{file.status === 'conflict' ? t('restore.conflict') : file.status === 'unprotected' ? t('restore.unsafe') : file.status === 'unchanged' ? t('restore.unchanged') : file.target.kind === 'absent' ? t('restore.delete') : t('restore.original')}{file.source === 'observed' ? ` · ${t('observed')}` : ''}</span></span></label>)}
      {readyInternalPaths.length > 0 && <label className="flex items-start gap-2 rounded-md bg-muted/50 p-2 text-xs"><input type="checkbox" checked={readyInternalPaths.every(path => selected.includes(path))} disabled={review.restoring} onChange={event => setSelected(previous => event.target.checked ? [...new Set([...previous, ...readyInternalPaths])] : previous.filter(path => !readyInternalPaths.includes(path)))} /><span>{internalLabel}</span></label>}
      {internalFiles.some(file => file.status === 'conflict' || file.status === 'unprotected') && <p className="text-xs">{t('restore.unsafeInternal')}</p>}
      {internalFiles.length > 0 && internalFiles.every(file => file.status === 'unchanged') && <p className="text-xs">{t('restore.unchangedInternal')}</p>}
    </div>}
    {plan.mode === 'both' && <p className="mt-3">{t('restore.warning')}</p>}
  </ConfirmDialog>;
}

export default function ChatReviewSidePanel({ width, minWidth, maxWidth, isMobile, onResizeStart, onResizeBy }: {
  width: number; minWidth: number; maxWidth: number; isMobile: boolean; onResizeStart: (event: MouseEvent<HTMLDivElement>) => void; onResizeBy: (delta: number) => void;
}) {
  const { t } = useTranslation('chat', { keyPrefix: 'review' });
  const review = useChatReview();
  if (!review?.panelOpen) return null;
  const header = <div className="flex min-w-0 flex-1 items-center gap-1">
    <button type="button" onClick={() => review.open('changes')} aria-pressed={review.tab === 'changes'} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs ${review.tab === 'changes' ? 'bg-neutral-100 font-medium text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100' : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}><Files className="h-3.5 w-3.5" />{t('changes')}</button>
    <button type="button" onClick={() => review.open('git')} aria-pressed={review.tab === 'git'} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs ${review.tab === 'git' ? 'bg-neutral-100 font-medium text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100' : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}><GitBranch className="h-3.5 w-3.5" />Git</button>
    <button type="button" aria-label={t('history.title')} onClick={() => review.open('checkpoints')} aria-pressed={review.tab === 'checkpoints'} className={`rounded-md p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 ${review.tab === 'checkpoints' ? 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100' : 'text-neutral-400'}`}><History className="h-3.5 w-3.5" /></button>
    <button type="button" className="ml-auto rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800" aria-label={t('refresh')} onClick={() => { void review.refresh(); void review.refreshGit(); }}><RefreshCw className={`h-3.5 w-3.5 ${review.loading ? 'animate-spin' : ''}`} /></button>
  </div>;
  return <><ToolSidePanel title={t('title')} icon={Files} headerContent={header} width={width} minWidth={minWidth} maxWidth={maxWidth} isMobile={isMobile} closeLabel={t('close')} resizeLabel={t('resize')} onClose={review.close} onResizeStart={onResizeStart} onResizeBy={onResizeBy}>
    <div className="flex h-full min-h-0 flex-col bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100" data-testid="chat-review-panel">
      {review.error && !review.plan && <div role="alert" className="shrink-0 break-words bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">{review.error}</div>}
      {review.data.busy && <div className="shrink-0 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">{review.data.busyReason ?? t('busy')}</div>}
      {review.running && !review.data.busy && <div className="shrink-0 px-3 py-2 text-xs text-neutral-500">{t('running')}</div>}
      <div className={`min-h-0 flex-1 ${review.tab === 'changes' ? 'overflow-hidden' : 'overflow-y-auto'}`}>{review.tab === 'changes' ? <ChangesReviewTab wide={!isMobile && width >= 700} /> : review.tab === 'checkpoints' ? <CheckpointHistoryTab /> : <GitReviewTab key={JSON.stringify([review.project?.name, review.project?.fullPath || review.project?.path])} />}</div>
    </div>
  </ToolSidePanel>{review.plan && <RestoreDialog key={review.plan.id} plan={review.plan} />}</>;
}
