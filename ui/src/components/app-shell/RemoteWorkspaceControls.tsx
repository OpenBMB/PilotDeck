import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Cable, ChevronRight, CircleAlert, ExternalLink, Loader2, RefreshCw, RotateCw, Server, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../../utils/api';
import { remoteJson } from '../project-creation-wizard/data/remoteWorkspaceApi';
import type { Project } from '../../types/app';
import { useFloatingPanel } from '../ui/useFloatingPanel';
import { useRemoteWorkspace } from './useRemoteWorkspace';

const actionStyle = 'flex h-9 w-full items-center text-left gap-2 rounded-lg px-2 text-[13px] text-neutral-600 transition-colors hover:bg-[var(--pd-accent-hover,#eff6ff)] hover:text-[var(--pd-accent-strong,#1d4ed8)] focus:bg-[var(--pd-focus,#eff6ff)] focus:text-[var(--pd-accent-strong,#1d4ed8)] focus:outline-none dark:text-neutral-300 dark:hover:bg-[var(--pd-accent-hover,#172554)] dark:hover:text-[var(--pd-accent-strong,#bfdbfe)] dark:focus:bg-[var(--pd-focus,#172554)] dark:focus:text-[var(--pd-accent-strong,#bfdbfe)] disabled:opacity-50 [&>svg]:shrink-0 [&>svg]:text-neutral-400';
type Action = 'check' | 'reconnect';

export default function RemoteWorkspaceControls({ project }: { project: Project }) {
  const { t } = useTranslation();
  const status = useRemoteWorkspace(project);
  const [view, setView] = useState<'connection' | 'ports'>();
  const forwards = usePortForwards(project, view === 'ports');
  const [pending, setPending] = useState<Action>();
  const [result, setResult] = useState<{ action: Action; elapsedMs: number }>();
  const [error, setError] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setView(undefined);
  const { panelRef, style } = useFloatingPanel(!!view, trigger, close, {
    side: 'below', width: view === 'ports' ? 380 : 224, maxHeight: 540,
  });
  const state = pending === 'reconnect' ? 'reconnecting' : status.state;
  const host = project.executionHost || 'SSH';

  useEffect(() => {
    if (view) panelRef.current?.focus({ preventScroll: true });
  }, [view, panelRef]);

  const run = async (action: Action) => {
    if (pending) return;
    setPending(action);
    setResult(undefined);
    setError('');
    try {
      const response = await api.post(`/remote/projects/${encodeURIComponent(project.name)}/${action}`, {});
      const { elapsedMs } = await remoteJson<{ elapsedMs: number }>(response);
      setResult({ action, elapsedMs });
      status.reportProbe();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // A rejected replacement says nothing about the active connection.
      if (action === 'check') status.reportProbe(message);
      else setError(message);
    } finally { setPending(undefined); }
  };

  return <>
    <button type="button" ref={trigger} aria-expanded={!!view} aria-haspopup="dialog"
      title={status.error || host} onClick={() => {
        if (view) return close();
        setResult(undefined);
        setError('');
        setView('connection');
      }}
      className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800">
      {pending ? <Loader2 size={13} className="animate-spin" aria-hidden /> :
        <span className={`h-1.5 w-1.5 rounded-full ${state === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'}`} />}
      <span aria-live="polite">{t(`remoteWorkspace.${state}`)}</span>
      {status.manual && <CircleAlert size={13} className="text-amber-600" aria-label={t('remoteWorkspace.manual')} />}
    </button>
    {view && createPortal(
      <div role="dialog" ref={panelRef} style={style} tabIndex={-1}
        aria-label={t(view === 'ports' ? 'remoteWorkspace.ports' : 'remoteWorkspace.connection')}
        className="overflow-y-auto rounded-xl border border-neutral-200 bg-white text-[13px] text-neutral-600 shadow-xl shadow-black/10 outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
        {view === 'ports' ? <PortForwards forwards={forwards} back={() => setView('connection')}
          close={() => { close(); trigger.current?.focus(); }} /> :
          <>
            <div className="flex items-center gap-2 border-b border-neutral-200 px-3.5 py-2.5 dark:border-neutral-700">
              <Server size={16} strokeWidth={1.75} className="shrink-0 text-neutral-400" />
              <span className="truncate" title={host}>{host}</span>
            </div>
            {status.manual && <div className="px-4 pt-3 text-xs text-amber-700 dark:text-amber-400">
              <strong>{t('remoteWorkspace.manual')}</strong>
              <p className="mt-1">{t('remoteWorkspace.manualHint')}</p>
            </div>}
            <div className="p-1.5">
              <button type="button" className={actionStyle} onClick={() => setView('ports')}>
                <Cable size={16} strokeWidth={1.75} />{t('remoteWorkspace.ports')}<ChevronRight size={14} className="ml-auto" />
              </button>
              <button type="button" className={actionStyle} disabled={!!pending} onClick={() => void run('check')}>
                <RefreshCw size={16} strokeWidth={1.75} className={pending === 'check' ? 'animate-spin' : ''} />{t('remoteWorkspace.check')}
              </button>
              <button type="button" className={actionStyle} disabled={!!pending} onClick={() => void run('reconnect')}>
                <RotateCw size={16} strokeWidth={1.75} className={pending === 'reconnect' ? 'animate-spin' : ''} />{t('remoteWorkspace.reconnect')}
              </button>
            </div>
            {(error || status.error) ? <p role="alert" className="break-words px-4 pb-3 text-xs text-red-500">{error || status.error}</p>
              : result && state === 'connected' && <p role="status" className="px-4 pb-3 text-xs text-neutral-500 dark:text-neutral-400">
                {t(result.action === 'check' ? 'remoteWorkspace.checked' : 'remoteWorkspace.reconnected', { ms: result.elapsedMs })}
              </p>}
          </>}
      </div>, document.body)}
  </>;
}

type Forward = { id: string; remotePort: number; localPort: number; state: 'connecting' | 'connected' | 'reconnecting'; error?: string };

// Keep in-flight submissions and drafts when navigating back. Poll only in the port view.
function usePortForwards(project: Project, open: boolean) {
  const [ports, setPorts] = useState<Forward[]>([]);
  const [remotePort, setRemotePort] = useState(''), [localPort, setLocalPort] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [listError, setListError] = useState('');
  const base = `/remote/connections/${encodeURIComponent(project.location!.connectionId!)}`;
  useEffect(() => {
    if (!open || busy) return;
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const result = await remoteJson<{ ports: Forward[] }>(await api.get(`${base}/ports`));
        if (!stopped) { setPorts(result.ports); setListError(''); }
      } catch (e) { if (!stopped) setError(String(e instanceof Error ? e.message : e)); }
      if (!stopped) timer = setTimeout(refresh, 2000);
    };
    void refresh();
    return () => { stopped = true; clearTimeout(timer); };
  }, [base, busy, open]);
  const change = async (operation: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await operation(); }
    catch (e) { setError(String(e instanceof Error ? e.message : e)); }
    finally { setBusy(false); }
  };
  return { base, ports, remotePort, setRemotePort, localPort, setLocalPort, error: error || listError, busy, change };
}

function PortForwards({ forwards, back, close }: { forwards: ReturnType<typeof usePortForwards>; back: () => void; close: () => void }) {
  const { t } = useTranslation();
  const { base, ports, remotePort, setRemotePort, localPort, setLocalPort, error, busy, change } = forwards;
  return <div className="p-4 text-xs">
      <div className="mb-2 flex items-center gap-2">
        <button type="button" onClick={back} aria-label={t('remoteWorkspace.back')}><ArrowLeft size={16} /></button>
        <span className="flex-1 text-[13px] font-medium">{t('remoteWorkspace.ports')}</span>
        <button type="button" onClick={close} aria-label={t('remoteWorkspace.close')}><X size={16} /></button>
      </div>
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
  </div>;
}
