import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Loader2, Server, X } from 'lucide-react';
import { api } from '../../../utils/api';
import { remoteJson, type SshProfile } from '../data/remoteWorkspaceApi';

type Props = { profile?: SshProfile; onConnected: (profile: SshProfile) => void; onCancel: () => void; onBusyChange: (busy: boolean) => void };

export default function AddSshConnectionForm({ profile: initial, onConnected, onCancel, onBusyChange }: Props) {
  const { t } = useTranslation();
  const label = (key: string) => t(`projectWizard.creation.${key}`);
  const [name, setName] = useState(initial?.name || ''), [host, setHost] = useState(initial?.host || '');
  const [port, setPort] = useState(initial?.port?.toString() || ''), [identityFile, setIdentityFile] = useState(initial?.identityFile || '');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const pickIdentity = async () => {
    setPicking(true); onBusyChange(true); setError('');
    try {
      const path = await window.pilotdeckDesktop?.pickSshIdentity?.();
      if (path) setIdentityFile(path);
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    finally { setPicking(false); onBusyChange(false); }
  };
  const saved = useRef<{ key: string; profile: SshProfile }>();
  const connect = async () => {
    if (busy || picking || !host.trim()) return;
    setBusy(true); onBusyChange(true); setError('');
    try {
      const input = { name: name.trim() || host.trim(), host: host.trim(), ...(port ? { port: Number(port) } : {}), ...(identityFile.trim() ? { identityFile: identityFile.trim() } : {}) };
      const key = JSON.stringify(input);
      if (initial) {
        const profile = await remoteJson<SshProfile>(await api.put(`/remote/connections/${encodeURIComponent(initial.id)}`, input));
        onConnected(profile);
        return;
      }
      const profile = saved.current?.key === key ? saved.current.profile : await remoteJson<SshProfile>(await api.post('/remote/connections', input));
      saved.current = { key, profile };
      await remoteJson(await api.post(`/remote/connections/${encodeURIComponent(profile.id)}/connect`, {}));
      onConnected(profile);
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); onBusyChange(false); }
  };
  return <form className="project-ssh-form" onSubmit={event => { event.preventDefault(); void connect(); }}>
    <div className="project-ssh-symbol"><Server size={28} /></div>
    <label>{label('hostName')}<input autoFocus value={name} maxLength={120} placeholder={label('hostHint')} onChange={e => setName(e.target.value)} disabled={busy} /></label>
    <div className="project-ssh-host-row">
      <label>{label('host')}<input required value={host} placeholder={label('hostPlaceholder')} onChange={e => setHost(e.target.value)} disabled={busy} autoCapitalize="none" spellCheck={false} /></label>
      <label>{label('port')}<input type="number" min={1} max={65535} value={port} placeholder="22" onChange={e => setPort(e.target.value)} disabled={busy} /></label>
    </div>
    <label htmlFor="ssh-identity">{label('identity')} <span className="project-field-optional">{label('optional')}</span></label>
    <div className="project-identity-control">
      <input id="ssh-identity" value={identityFile} placeholder={label('identityPlaceholder')} onChange={e => setIdentityFile(e.target.value)} disabled={busy || picking} spellCheck={false} />
      {identityFile && <button className="project-icon-button" type="button" aria-label={label('clearIdentity')} disabled={busy || picking} onClick={() => setIdentityFile('')}><X size={16} /></button>}
      {window.pilotdeckDesktop?.pickSshIdentity && <button className="project-identity-browse" type="button" disabled={busy || picking} onClick={() => void pickIdentity()}><FolderOpen size={17} />{label('browseIdentity')}</button>}
    </div>
    <p className="project-create-hint">{label('sshHint')}</p>
    {initial && <p className="project-create-hint">{label('editHostHint')}</p>}
    {error && <p className="project-create-error" role="alert">{error}</p>}
    {busy && <p className="project-create-status" role="status"><Loader2 size={16} className="animate-spin" />{label('connecting')}</p>}
    <footer className="project-create-actions"><button type="button" disabled={busy || picking} onClick={onCancel}>{label('cancel')}</button><button className="project-create-primary" type="submit" disabled={busy || picking || !host.trim()}>{label(initial ? 'saveHost' : 'connect')}</button></footer>
  </form>;
}
