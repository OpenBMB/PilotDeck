import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, Cloud, FileCheck2, Laptop, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CollaborationTaskView } from '../../../../../src/agent/collaboration/presentation';

const icons = { direct: Laptop, prepare: ShieldCheck, execute: Cloud, integrate: FileCheck2 };

export default function WorkerFlow({
  tasks,
  onOpen,
}: {
  tasks: CollaborationTaskView[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('chat');
  const canvas = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const levels = new Map<string, number>();
  const byId = new Map(tasks.map((task) => [task.id, task]));
  function level(task: CollaborationTaskView, seen: Set<string>): number {
    const known = levels.get(task.id);
    if (known !== undefined) return known;
    if (seen.has(task.id)) return 0;
    const ancestors = new Set([...seen, task.id]);
    const depth = Math.max(
      0,
      ...(task.parents ?? []).map((id) => {
        const parent = byId.get(id);
        return parent ? level(parent, ancestors) + 1 : 0;
      }),
    );
    levels.set(task.id, depth);
    return depth;
  }
  const rows: CollaborationTaskView[][] = [];
  for (const task of tasks) (rows[level(task, new Set())] ??= []).push(task);

  useLayoutEffect(() => {
    const root = canvas.current;
    if (!root) return;
    function measure() {
      if (!root) return;
      const origin = root.getBoundingClientRect();
      const boxes = new Map(
        Array.from(
          root.querySelectorAll<HTMLElement>('[data-worker-node]'),
          (el) => [el.dataset.workerNode, el.getBoundingClientRect()] as const,
        ),
      );
      const next: string[] = [];
      for (const task of tasks)
        for (const parent of task.parents?.length ? task.parents : [null]) {
          const a =
              parent === null
                ? { left: origin.left, width: origin.width, bottom: origin.top }
                : boxes.get(parent),
            b = boxes.get(task.id);
          if (!a || !b) continue;
          const x1 = a.left + a.width / 2 - origin.left,
            y1 = a.bottom - origin.top;
          const x2 = b.left + b.width / 2 - origin.left,
            y2 = b.top - origin.top;
          const mid = (y1 + y2) / 2;
          next.push(`M${x1} ${y1} C${x1} ${mid},${x2} ${mid},${x2} ${y2} M${x2 - 3} ${y2 - 5} l3 4 3 -4`);
        }
      setPaths((previous) => (previous.join('|') === next.join('|') ? previous : next));
    }
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    root.querySelectorAll('[data-worker-node]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [tasks]);

  return (
    <div className="overflow-x-auto border-t border-[var(--pd-border,#ddd)] px-3 pb-4 dark:border-neutral-700">
      <div ref={canvas} className="relative grid min-w-full w-max gap-6 pt-6">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full text-neutral-400 dark:text-neutral-500"
        >
          {paths.map((path, index) => (
            <path key={index} d={path} fill="none" stroke="currentColor" strokeWidth="1.4" />
          ))}
        </svg>
        {rows.map((row, index) => (
          <div key={index} className="relative flex justify-center gap-3">
            {row.map((task) => {
              const phase = task.phase ?? (task.role === 'cloud' ? 'execute' : 'direct');
              const Icon = icons[phase];
              const done = task.state === 'accepted';
              const state =
                task.decision === 'deny' && phase === 'prepare'
                  ? 'withheldDecision'
                  : done && phase === 'prepare'
                    ? 'released'
                    : done && phase === 'execute'
                      ? 'delivered'
                      : done && task.files.length
                        ? 'written'
                        : done
                          ? 'finished'
                          : task.state;
              const information =
                task.question || (done || task.state === 'failed' ? task.report : task.progress);
              return (
                <button
                  type="button"
                  key={task.id}
                  data-worker-node={task.id}
                  aria-label={t('collaboration.openTask', {
                    name: t('collaboration.phase.' + phase) + ' · ' + task.description,
                  })}
                  onClick={() => onOpen(task.id)}
                  className={`group ${row.length === 1 ? 'w-72' : 'w-56'} max-w-[calc(100vw-5rem)] rounded-lg border border-[var(--pd-border,#dedede)] bg-[var(--pd-surface,#fff)] p-3 text-left hover:border-[var(--pd-accent)] focus-visible:outline-[var(--pd-accent)] dark:border-neutral-700 dark:bg-[var(--pd-surface,#171717)]`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Icon size={15} className="text-[var(--pd-accent)]" />
                    {t('collaboration.phase.' + phase)}
                    <ArrowUpRight size={13} className="ml-auto text-neutral-400" />
                  </span>
                  <span className="mt-2 line-clamp-2 break-words text-[13px]" title={task.description}>
                    {task.description}
                  </span>
                  <span className="mt-1 block truncate text-xs text-neutral-500" title={task.model}>
                    {task.model}
                  </span>
                  <span
                    className={`mt-2 block text-xs ${done ? 'text-emerald-700 dark:text-emerald-400' : task.state === 'failed' ? 'text-red-600 dark:text-red-400' : 'text-[var(--pd-accent)]'}`}
                  >
                    {t('collaboration.state.' + state)}
                  </span>
                  {information && (
                    <span
                      className="mt-1 line-clamp-2 break-words text-xs text-neutral-500"
                      title={information}
                    >
                      {information}
                    </span>
                  )}
                  {(phase === 'execute' || (phase === 'prepare' && task.decision === 'allow')) && (
                    <span
                      className="mt-1 block truncate text-xs text-neutral-500"
                      title={task.materials.join(' · ')}
                    >
                      {task.materials.length
                        ? t('collaboration.materials') + ' · ' + task.materials.join(' · ')
                        : task.sent || phase === 'prepare'
                          ? t('collaboration.instructionsOnly')
                          : null}
                    </span>
                  )}
                  {task.files.length > 0 && (
                    <span title={task.files.join('\n')} className="mt-1 block truncate text-xs">
                      {task.files.join(' · ')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
