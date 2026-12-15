import { useEffect, useRef, useState } from 'react';
import { Activity, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../../utils/api';
import { remoteJson } from '../project-creation-wizard/data/remoteWorkspaceApi';

type Task = { id: string; pid: number; startedAt: number; exitCode: number | null };

export default function RemoteTasks({ project }: { project: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [tasks, setTasks] = useState<Task[]>();
  const [error, setError] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const response = await api.get(`/remote/projects/${encodeURIComponent(project)}/tasks`);
        const result = await remoteJson<{ tasks: Task[] }>(response);
        if (!stopped) { setTasks(result.tasks); setError(''); }
      } catch (e) {
        if (!stopped) setError(String(e instanceof Error ? e.message : e));
      }
      if (!stopped) timer = setTimeout(refresh, 5000);
    }
    void refresh();
    const outside = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      stopped = true; clearTimeout(timer);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [project, open]);

  const label = t('remoteWorkspace.tasks');
  return <div ref={panel}>
    <button type="button" aria-label={label} title={label} aria-expanded={open}
      className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
      onClick={() => { setTasks(undefined); setError(''); setOpen(!open); }}><Activity size={15} /></button>
    {open && <div role="dialog" aria-label={label} className="absolute right-0 top-full z-[100] mt-2 w-80 max-w-[90vw] rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900 shadow-xl dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
      <div className="mb-2 flex items-center justify-between"><strong>{label}</strong>
        <button type="button" onClick={() => setOpen(false)} aria-label={t('remoteWorkspace.close')}><X size={16} /></button>
      </div>
      <p className="mb-3 text-neutral-500">{t('remoteWorkspace.taskHint')}</p>
      {error ? <p role="alert" className="break-words text-red-500">{error}</p> : !tasks ? <Loader2 className="animate-spin" size={16} />
        : !tasks.length ? <p>{t('remoteWorkspace.noTasks')}</p> : <ul className="max-h-64 overflow-auto">
          {tasks.map(task => <li key={task.id} className="border-t py-2 dark:border-neutral-700">
            <div className="flex justify-between"><span>PID {task.pid}</span>
              {task.exitCode === null ? t('remoteWorkspace.running') : task.exitCode === 0 ? t('remoteWorkspace.completed')
                : <span className="text-red-500">{t('remoteWorkspace.failed')} ({task.exitCode})</span>}
            </div>
            <div className="mt-1 text-neutral-500">{new Date(task.startedAt).toLocaleString()} · {task.id.slice(0, 8)}</div>
          </li>)}
        </ul>}
    </div>}
  </div>;
}
