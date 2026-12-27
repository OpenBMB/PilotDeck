import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ListX, Minus, Plus } from 'lucide-react';
import { FileTypeIcon } from '../file-tree/components/FileTypeIcon';
import type { GitEntry } from './ChatReviewContext';

type Props = {
  label: string;
  files: GitEntry[];
  side: 'staged' | 'unstaged';
  isSelected: (path: string) => boolean;
  blocked: boolean;
  onSelection: (paths: string[], checked: boolean) => void;
  onAction: (files: GitEntry[]) => void;
  onDiff: (file: GitEntry) => void;
};
const iconButton = 'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--pd-focus,#8b5cf6)] disabled:cursor-default disabled:opacity-30 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-neutral-100';
const statusColor = (code: string) => code === 'A' || code === '?' ? 'text-emerald-600 dark:text-emerald-400'
  : code === 'D' ? 'text-red-500' : code === 'R' || code === 'C' ? 'text-blue-500' : 'text-amber-600 dark:text-amber-400';

export default function GitFileGroup({ label, files, side, isSelected, blocked, onSelection, onAction, onDiff }: Props) {
  const { t } = useTranslation('chat', { keyPrefix: 'review' });
  const [expanded, setExpanded] = useState(true);
  const checkbox = useRef<HTMLInputElement>(null), listId = useId();
  const selectedFiles = files.filter(file => isSelected(file.path));
  const allSelected = files.length > 0 && selectedFiles.length === files.length;
  const partial = selectedFiles.length > 0 && !allSelected;
  useEffect(() => { if (checkbox.current) checkbox.current.indeterminate = partial; }, [partial]);
  const actionFiles = selectedFiles.length ? selectedFiles : files;
  const actionLabel = side === 'staged' ? selectedFiles.length ? t('git.unstageSelected') : t('git.unstageAll')
    : selectedFiles.length ? t('git.stageSelected') : t('git.stageAll');
  const ActionIcon = side === 'staged' ? Minus : Plus;
  return <section role="group" aria-label={label} className="overflow-hidden rounded-md border border-neutral-200/70 dark:border-neutral-800">
    <div className="flex h-8 items-center gap-1.5 bg-neutral-50 px-2 dark:bg-neutral-900/70">
      <input ref={checkbox} type="checkbox" aria-label={t(allSelected ? 'git.deselectAll' : 'git.selectAll', { label })}
        aria-checked={partial ? 'mixed' : allSelected} checked={allSelected} disabled={!files.length}
        onChange={event => onSelection(files.map(file => file.path), event.target.checked)} className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--pd-focus,#7c3aed)]" />
      <button type="button" aria-label={t(expanded ? 'git.collapse' : 'git.expand', { label })} aria-expanded={expanded} aria-controls={listId}
        onClick={() => setExpanded(value => !value)} className="flex min-w-0 flex-1 items-center gap-1 text-left font-medium">
        <ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 transition-transform ${expanded ? '' : '-rotate-90'}`} />
        <span className="truncate">{label}</span>
        <span className="ml-1 rounded bg-neutral-200/70 px-1.5 py-0.5 text-[10px] tabular-nums text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
          {selectedFiles.length ? `${selectedFiles.length}/${files.length}` : files.length}
        </span>
      </button>
      {selectedFiles.length > 0 && <button type="button" aria-label={t('git.clearGroup', { label })} title={t('git.clear')} className={iconButton}
        onClick={() => onSelection(files.map(file => file.path), false)}><ListX aria-hidden="true" className="h-3.5 w-3.5" /></button>}
      <button type="button" aria-label={actionLabel} title={t('git.actionCount', { action: actionLabel, count: actionFiles.length })} className={iconButton}
        disabled={blocked || !actionFiles.length} onClick={() => onAction(actionFiles)}><ActionIcon aria-hidden="true" className="h-4 w-4" /></button>
    </div>
    {expanded && <div id={listId}>{files.map(file => {
      const slash = file.path.lastIndexOf('/'), name = file.path.slice(slash + 1), directory = slash >= 0 ? file.path.slice(0, slash) : '';
      const code = file.conflicted ? 'U' : file.untracked ? '?' : side === 'staged' ? file.indexStatus : file.worktreeStatus;
      const checked = isSelected(file.path);
      return <div key={file.path} className={`group flex h-8 items-center gap-2 px-2 hover:bg-neutral-50 dark:hover:bg-neutral-900 ${checked ? 'bg-[var(--pd-accent-soft,#f5f3ff)]' : ''}`}>
        <input type="checkbox" aria-label={t('git.select', { label, path: file.path })} checked={checked}
          onChange={event => onSelection([file.path], event.target.checked)} className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--pd-focus,#7c3aed)]" />
        <button type="button" aria-label={t('git.showDiff', { label, path: file.path })} title={file.originalPath ? `${file.path}\n← ${file.originalPath}` : file.path}
          onClick={() => onDiff(file)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-[var(--pd-accent-strong,#7c3aed)] dark:hover:text-[var(--pd-accent-strong,#a78bfa)]">
          <FileTypeIcon filename={name} className="h-3.5 w-3.5" />
          <span className="min-w-0 truncate">{name}</span>
          {(directory || file.originalPath) && <span className="min-w-0 shrink-[2] truncate text-[10px] text-neutral-400">{file.originalPath ? `← ${file.originalPath}` : directory}</span>}
        </button>
        <button type="button" aria-label={`${side === 'staged' ? t('git.unstage') : t('git.stage')} ${file.path}`} title={side === 'staged' ? t('git.unstage') : t('git.stage')}
          className={`${iconButton} opacity-60 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100`}
          disabled={blocked} onClick={() => onAction([file])}><ActionIcon aria-hidden="true" className="h-3.5 w-3.5" /></button>
        <span title={file.conflicted ? t('git.conflict') : code === '?' ? t('git.untracked') : code === 'A' ? t('added') : code === 'D' ? t('deleted') : code === 'R' ? t('git.renamed') : t('modified')}
          className={`w-3 shrink-0 text-center font-mono text-[11px] font-medium ${statusColor(code)}`}>{code}</span>
      </div>;
    })}</div>}
  </section>;
}
