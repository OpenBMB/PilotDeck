import WorkerFlow from './WorkerFlow';
import { useId, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleAlert,
  CirclePause,
  Cloud,
  FileText,
  Laptop,
  Loader2,
  Workflow,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  CollaborationTaskView,
  CollaborationView,
} from '../../../../../src/agent/collaboration/presentation';

const phases = {
  queued: [Circle, 'neutral'],
  running: [Loader2, 'active'],
  needs_material: [CirclePause, 'waiting'],
  blocked: [CirclePause, 'waiting'],
  review: [Circle, 'waiting'],
  publishing: [Loader2, 'active'],
  accepted: [CheckCircle2, 'success'],
  failed: [CircleAlert, 'error'],
  stopping: [Loader2, 'neutral'],
  cancelled: [XCircle, 'neutral'],
} as const;

const tones = {
  active: 'text-[var(--pd-accent)]',
  neutral: 'text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]',
  success: 'text-emerald-700 dark:text-emerald-400',
  error: 'text-red-700 dark:text-red-400',
  waiting: 'text-amber-700 dark:text-amber-400',
};

function Files({ label, paths, read }: { label: string; paths: string[]; read?: string[] }) {
  const { t } = useTranslation('chat');
  const [expanded, setExpanded] = useState(false);
  if (!paths.length) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
      <span className="text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]">{label}</span>
      {(expanded ? paths : paths.slice(0, 2)).map((path) => (
        <span
          key={path}
          title={path}
          className="inline-flex max-w-full items-center gap-1 rounded-md bg-[var(--pd-neutral-soft,#f5f5f5)] px-1.5 py-0.5 text-neutral-700 dark:bg-[var(--pd-neutral-soft,#303030)] dark:text-neutral-300"
        >
          <FileText className="h-3 w-3 shrink-0 text-neutral-400" aria-hidden="true" />
          <span className="min-w-0 break-all">{path}</span>
          {read?.includes(path) && (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">
              <Check className="h-3 w-3" />
              {t('collaboration.read')}
            </span>
          )}
        </span>
      ))}
      {paths.length > 2 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="rounded px-1 text-xs text-neutral-500 underline-offset-2 hover:underline dark:text-neutral-400"
        >
          {expanded ? t('collaboration.less') : t('collaboration.more', { count: paths.length - 2 })}
        </button>
      )}
    </div>
  );
}

function Task({ task, onOpen }: { task: CollaborationTaskView; onOpen: (id: string) => void }) {
  const { t } = useTranslation('chat');
  const cloud = task.role === 'cloud';
  const Role = cloud ? Cloud : Laptop;
  const [Status, tone] = phases[task.state];
  const status = task.state === 'accepted' && task.files.length ? 'written' : task.state;
  const waiting = task.state === 'needs_material' || task.state === 'blocked';
  return (
    <li className="min-w-0 border-t border-[var(--pd-border,#e5e5e5)] px-3.5 py-3 dark:border-[var(--pd-border,#343434)] sm:px-4">
      <div className="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 sm:grid-cols-[1rem_auto_minmax(0,1fr)_auto]">
        <Role
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]"
          strokeWidth={1.65}
        />
        <span className="text-[13px] font-medium">
          {t(cloud ? 'subagent.roles.cloud' : 'subagent.roles.local')}
        </span>
        <span
          title={task.model}
          className="col-span-2 col-start-2 row-start-2 min-w-0 truncate text-xs sm:col-span-1 sm:col-start-3 sm:row-start-1 text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]"
        >
          {task.model}
        </span>
        <span
          className={`col-start-3 row-start-1 inline-flex items-center gap-1 text-xs sm:col-start-4 ${tones[tone]}`}
        >
          <Status
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${Status === Loader2 ? 'motion-safe:animate-spin' : ''}`}
          />
          {t(`collaboration.state.${status}`)}
        </span>
      </div>
      <p className="my-1.5 break-words text-[13px] leading-5 text-neutral-700 dark:text-neutral-200">
        {task.description}
      </p>
      <div className="grid gap-1.5">
        <Files
          label={t('collaboration.materials')}
          paths={task.materials}
          read={cloud ? task.readMaterials : undefined}
        />
        {cloud && !task.materials.length && task.sent && (
          <span className="text-xs text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]">
            {t('collaboration.instructionsOnly')}
          </span>
        )}
        <Files
          label={t(task.state === 'accepted' ? 'collaboration.published' : 'collaboration.staged')}
          paths={task.files}
        />
        {task.progress && !['accepted', 'cancelled', 'failed'].includes(task.state) && (
          <span
            className="line-clamp-2 break-words text-xs text-neutral-600 dark:text-neutral-300"
            title={task.progress}
          >
            {task.progress}
          </span>
        )}
        {task.question && (waiting || task.state === 'running') && (
          <span className="break-words text-xs text-amber-700 dark:text-amber-400">{task.question}</span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-xs text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]">
          {task.updates > 0 && t('collaboration.receipts', { received: task.received, total: task.updates })}
        </span>
        <button
          type="button"
          aria-label={t('collaboration.openTask', { name: task.description })}
          onClick={() => onOpen(task.id)}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-[var(--pd-accent)] dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          {t('collaboration.open')}
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

export default function CollaborationCard({
  view,
  onOpen,
}: {
  view: CollaborationView;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('chat');
  const [expanded, setExpanded] = useState(true);
  const bodyId = useId();
  const heading = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--pd-accent-soft,#eeecff)] text-[var(--pd-accent-strong,#5b5ce2)]">
        <Workflow className="h-4 w-4" strokeWidth={1.7} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[13px] font-semibold">{t('collaboration.title')}</span>
        <span className="block truncate text-xs text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]">
          {t('collaboration.coordinator')} · {view.coordinator}
        </span>
      </span>
    </>
  );
  const headerClass = 'flex w-full min-w-0 items-center gap-2.5 px-3.5 py-3 sm:px-4';
  return (
    <section
      aria-label={t('collaboration.title')}
      data-collaboration-turn
      className="my-2 min-w-0 overflow-hidden rounded-xl border border-[var(--pd-border,#e5e5e5)] bg-[var(--pd-surface,#fff)] text-[var(--pd-ink,#171717)] dark:border-[var(--pd-border,#343434)] dark:bg-[var(--pd-surface,#171717)] dark:text-[var(--pd-ink,#f5f5f5)]"
    >
      {view.tasks.length ? (
        <button
          type="button"
          className={
            headerClass +
            ' hover:bg-[var(--pd-neutral-hover,#fafafa)] focus-visible:outline-offset-[-2px] dark:hover:bg-[var(--pd-neutral-hover,#262626)]'
          }
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded(!expanded)}
        >
          {heading}
          <span className="text-xs text-[var(--pd-muted,#737373)] dark:text-[var(--pd-muted,#a3a3a3)]">
            {t('collaboration.taskCount', { count: view.tasks.length })}
          </span>
          <ChevronDown className={`h-4 w-4 text-neutral-400 ${expanded ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        <div className={headerClass}>{heading}</div>
      )}
      {view.withheld > 0 && (
        <p className="m-0 flex items-center gap-2 border-t border-[var(--pd-border,#e5e5e5)] px-4 py-2 text-xs text-amber-700 dark:border-[var(--pd-border,#343434)] dark:text-amber-400">
          <CirclePause className="h-3.5 w-3.5 shrink-0" />
          {t('collaboration.withheld', { count: view.withheld })}
        </p>
      )}
      {view.workflow && expanded && view.tasks.length > 0 && <div id={bodyId}><WorkerFlow tasks={view.tasks} onOpen={onOpen} /></div>}
      {!view.workflow && view.tasks.length > 0 && (
        <ul id={bodyId} hidden={!expanded} className="m-0 list-none p-0">
          {view.tasks.map((task) => (
            <Task key={task.id} task={task} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}
