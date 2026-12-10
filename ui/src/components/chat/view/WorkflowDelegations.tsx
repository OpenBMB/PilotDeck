import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Check, Circle, CircleAlert, CirclePause, Cloud, Laptop, Loader2, Workflow, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CollaborationTaskView, CollaborationView } from '../../../../../src/agent/collaboration/presentation';

export function WorkerStatus({ task }: { task: CollaborationTaskView }) {
  const { t } = useTranslation('chat');
  const denied = task.phase === 'prepare' && task.decision === 'deny';
  const done = task.state === 'accepted';
  const failed = denied || task.state === 'failed';
  const active = ['running', 'publishing', 'stopping'].includes(task.state);
  const Icon = failed ? CircleAlert : done ? Check : active ? Loader2 :
    ['blocked','needs_material'].includes(task.state) ? CirclePause : Circle;
  const label = denied ? 'withheldDecision' : done ? (
    task.phase === 'prepare' ? 'released' : task.phase === 'execute' ? (task.explicitHandoff && task.files.length ? 'sandboxComplete' : 'delivered') :
    task.files.length ? 'written' : 'finished'
  ) : task.state;
  return <span className={'inline-flex shrink-0 items-center gap-1 text-xs ' + (failed ? 'text-red-600 dark:text-red-400' :
    done ? 'text-emerald-700 dark:text-emerald-400' : active ? 'text-[var(--pd-accent)]' : 'text-neutral-500 dark:text-neutral-400')}>
    <Icon size={12} aria-hidden="true" className={active ? 'motion-safe:animate-spin' : undefined} />
    {t('collaboration.state.' + label)}
  </span>;
}

export function WorkflowHeader({ view, onOverview }: { view: CollaborationView; onOverview: () => void }) {
  const { t } = useTranslation('chat');
  return <section aria-label={t('collaboration.title')} data-collaboration-turn className="py-1">
    <div className="flex items-center gap-2">
      <span className="rounded-lg bg-[var(--pd-accent-soft,#eeecff)] p-1.5 text-[var(--pd-accent-strong,#5b5ce2)]"><Workflow size={14} /></span>
      <strong className="text-sm font-semibold">{t('collaboration.coordinator')}</strong>
      {view.tasks.length > 0 && <button type="button" onClick={onOverview} className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800">
        {t('collaboration.overview')} <ArrowUpRight size={13} />
      </button>}
    </div>
    {view.withheld > 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{t('collaboration.withheld', {count: view.withheld})}</p>}
  </section>;
}

export function WorkerDelegations({ tasks, onOpen }: { tasks: CollaborationTaskView[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation('chat');
  const ids = new Set(tasks.map(task => task.id));
  const parallel = tasks.filter(task => !task.parents?.some(id => ids.has(id))).length > 1;
  return <div data-workflow-delegation className="my-1 flex min-w-0 flex-wrap items-center gap-1.5 border-l-2 border-neutral-200 pl-2 text-xs dark:border-neutral-700">
    <span className="text-neutral-500 dark:text-neutral-400">{t(!tasks.length ? 'collaboration.dispatching' : parallel ? 'collaboration.parallel' : 'collaboration.delegated')}</span>
    {tasks.map(task => {
      const Role = task.role === 'cloud' ? Cloud : Laptop;
      const name = !task.explicitHandoff && (task.phase === 'prepare' || task.phase === 'integrate') ? t('collaboration.step.' + task.phase) : task.description;
      return <button key={task.id} type="button" data-worker-chip={task.id}
        aria-label={t('collaboration.openTask', { name: t('collaboration.executor.' + task.role) + ' · ' + name })}
        title={task.description} onClick={() => onOpen(task.id)}
        className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1.5 text-left hover:border-[var(--pd-accent)] dark:border-neutral-700 dark:bg-neutral-800">
        <Role size={13} aria-hidden="true" className="shrink-0 text-neutral-500 dark:text-neutral-400" />
        <span className="shrink-0 text-neutral-500 dark:text-neutral-400">{t('collaboration.executor.' + task.role)}</span>
        <span className="min-w-0 max-w-48 truncate">{name}</span>
        <WorkerStatus task={task} />
      </button>;
    })}
  </div>;
}

export function WorkflowPanel({ title, closeLabel, onClose, children, action }: {
  title: string; closeLabel: string; onClose: () => void; children: ReactNode; action?: ReactNode;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    const trigger = document.activeElement;
    close.current?.focus({ preventScroll: true });
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); ref.current(); } };
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(<aside data-modal-overlay role="dialog" aria-label={title}
    className="fixed inset-y-0 right-0 z-[10000] flex w-full flex-col border-l border-neutral-200 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-900 sm:max-w-[min(48vw,720px)]">
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-2 dark:border-neutral-700">
      <h2 className="mr-auto text-sm font-semibold">{title}</h2>
      {action}
      <button ref={close} type="button" onClick={onClose} className="inline-flex items-center gap-1 rounded p-1.5 text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800">
        {closeLabel}<X size={15} />
      </button>
    </div>
    {children}
  </aside>, document.body);
}
