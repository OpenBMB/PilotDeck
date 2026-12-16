import { useEffect, useRef, useState } from 'react';
import { Cable, ExternalLink, Loader2, RotateCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../../utils/api';
import { remoteJson } from '../project-creation-wizard/data/remoteWorkspaceApi';
import type { Project } from '../../types/app';
import RemoteTasks from './RemoteTasks';
import { useRemoteWorkspace } from './useRemoteWorkspace';

type Forward = { id: string; remotePort: number; localPort: number; state: 'connecting' | 'connected' | 'reconnecting'; error?: string };
export default function RemoteWorkspaceControls({ project }: { project: Project }) {
  const { t } = useTranslation();
  const status = useRemoteWorkspace(project);
  const [dialog, setDialog] = useState<'ports' | 'tasks'>();
  const open = dialog === 'ports';
  const [ports, setPorts] = useState<Forward[]>([]);
  const [remotePort, setRemotePort] = useState(''), [localPort, setLocalPort] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const base = `/remote/connections/${encodeURIComponent(project.location!.connectionId!)}`;
  useEffect(() => {
    if (!open) return;
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const result = await remoteJson<{ ports: Forward[] }>(await api.get(`${base}/ports`));
        if (!stopped) setPorts(result.ports);
      } catch (e) { if (!stopped) setError(String(e instanceof Error ? e.message : e)); }
      if (!stopped) timer = setTimeout(refresh, 2000);
    };
    void refresh();
    return () => { stopped = true; clearTimeout(timer); };
  }, [base, open]);
  useEffect(() => {
    if (!dialog) return;
    const outside = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node)) setDialog(undefined); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setDialog(undefined); };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [dialog]);
  const change = async (operation: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await operation(); setPorts((await remoteJson<{ ports: Forward[] }>(await api.get(`${base}/ports`))).ports); }
    catch (e) { setError(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  };
  return <div ref={panel} className="relative flex items-center gap-3 text-xs">
    <span title={status.error || project.executionHost} className="flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400" aria-live="polite">
      <span className={`h-1.5 w-1.5 rounded-full ${status.state === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      {t(`remoteWorkspace.${status.state}`)}
    </span>
    {status.manual && <span className="text-amber-700 dark:text-amber-400" title={t('remoteWorkspace.manualHint')}>
      {t('remoteWorkspace.manual')}
    </span>}
    {status.state !== 'connected' && <button type="button" onClick={status.retry} title={status.error} aria-label={t('remoteWorkspace.retry')} className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"><RotateCw size={13} /></button>}
    <RemoteTasks key={project.name} project={project.name} open={dialog === 'tasks'}
      onToggle={() => setDialog(dialog === 'tasks' ? undefined : 'tasks')} />
    <button type="button" aria-expanded={open} onClick={() => setDialog(open ? undefined : 'ports')} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800">
      <Cable size={15} />{t('remoteWorkspace.ports')}
    </button>
    {open && <div role="dialog" aria-label={t('remoteWorkspace.ports')} className="absolute right-0 top-full z-[100] mt-2 w-[380px] max-w-[90vw] rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900 shadow-xl dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
      <div className="mb-2 flex items-center justify-between"><strong>{t('remoteWorkspace.ports')}</strong><button type="button" onClick={() => setDialog(undefined)} aria-label={t('remoteWorkspace.close')}><X size={16} /></button></div>
      <p className="mb-3 text-neutral-500">{t('remoteWorkspace.portHint')}</p>
      {ports.length === 0 && <p className="my-4 text-neutral-500">{t('remoteWorkspace.noPorts')}</p>}
      <ul className="max-h-56 overflow-y-auto">{ports.map(port => <li key={port.id} className="mb-2 rounded-lg bg-neutral-50 p-2 dark:bg-neutral-800">
        <div className="flex items-center gap-2"><span className="flex-1 font-mono">{port.remotePort} → 127.0.0.1:{port.localPort}</span>
          {port.state === 'connected' && <a href={`http://127.0.0.1:${port.localPort}`} target="_blank" rel="noopener noreferrer" aria-label={t('remoteWorkspace.openBrowser')}><ExternalLink size={14} /></a>}
          <button type="button" disabled={busy} aria-label={t('remoteWorkspace.stopPort', { port: port.localPort })} onClick={() => void change(async () => remoteJson(await api.delete(`${base}/ports/${port.id}`)))} data-port-stop={port.id}><X size={14} /></button>
        </div><div className="mt-1 text-neutral-500">{t(`remoteWorkspace.${port.state}`)}</div>
        {port.error && <p className="mt-1 break-words text-red-500">{port.error}</p>}
      </li>)}</ul>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void change(async () => { await remoteJson(await api.post(`${base}/ports`, { remotePort: Number(remotePort), localPort: localPort ? Number(localPort) : 0 })); setRemotePort(''); setLocalPort(''); }); }}>
        <label className="min-w-0 flex-1">{t('remoteWorkspace.remotePort')}<input required type="number" min="1" max="65535" value={remotePort} onChange={e => setRemotePort(e.target.value)} className="mt-1 w-full rounded-md border border-neutral-300 bg-transparent px-2 py-1.5 dark:border-neutral-600" placeholder="3000" /></label>
        <label className="min-w-0 flex-1">{t('remoteWorkspace.localPort')}<input type="number" min="1" max="65535" value={localPort} onChange={e => setLocalPort(e.target.value)} className="mt-1 w-full rounded-md border border-neutral-300 bg-transparent px-2 py-1.5 dark:border-neutral-600" placeholder={t('remoteWorkspace.automatic')} /></label>
        <button disabled={busy} type="submit" className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-3 py-2 text-white disabled:opacity-50">{busy && <Loader2 size={14} className="animate-spin" />}{t('remoteWorkspace.forward')}</button>
      </form>
      {error && <p role="alert" className="mt-2 break-words text-red-500">{error}</p>}
    </div>}
  </div>;
}
