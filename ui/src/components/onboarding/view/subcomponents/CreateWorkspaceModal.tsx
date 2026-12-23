import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, ChevronDown, Folder, FolderOpen, Laptop, Loader2, MoreHorizontal, Pencil, Plus, Server, Trash2, X } from 'lucide-react';
import { api } from '../../../../utils/api';
import { useFloatingPanel } from '../../../ui/useFloatingPanel';
import { useWorkspaceFolderPicker } from '../../../project-creation-wizard/hooks/useWorkspaceFolderPicker';
import FolderBrowserModal from '../../../project-creation-wizard/components/FolderBrowserModal';
import AddSshConnectionForm from '../../../project-creation-wizard/components/AddSshConnectionForm';
import { listSshProfiles, remoteFolderSource, remoteJson, type SshProfile } from '../../../project-creation-wizard/data/remoteWorkspaceApi';
import { createWorkspaceRequest } from '../../../project-creation-wizard/data/workspaceApi';
import useOnboardingWorkspace from '../hooks/useOnboardingWorkspace';
import WorkspaceStep from './WorkspaceStep';
import '../Onboarding.css';
import '../ProjectCreation.css';

type Props = { onClose: () => void; onProjectCreated?: (project?: Record<string, unknown>) => void };
const basename = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path;

export default function CreateWorkspaceModal({ onClose, onProjectCreated }: Props) {
  const { t } = useTranslation();
  const label = (key: string, values?: Record<string, unknown>) => t(`projectWizard.creation.${key}`, values);
  const clone = useOnboardingWorkspace();
  const [view, setView] = useState<'project' | 'ssh' | 'delete' | 'clone'>('project');
  const [editing, setEditing] = useState<SshProfile>();
  const [hostActions, setHostActions] = useState<string>();
  const [deleting, setDeleting] = useState<SshProfile>();
  const [references, setReferences] = useState<{ name: string; rootPath: string }[]>([]);
  const [profiles, setProfiles] = useState<SshProfile[]>([]);
  const [hostError, setHostError] = useState(''), [loadingHosts, setLoadingHosts] = useState(true);
  const [selected, setSelected] = useState('local');
  const [folders, setFolders] = useState<Record<string, string>>({});
  const [customName, setCustomName] = useState<string>();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const panel = useRef<HTMLDivElement>(null), locationButton = useRef<HTMLButtonElement>(null);
  const { panelRef: menuRef, style: menuStyle } = useFloatingPanel(menu, locationButton, () => setMenu(false), { width: 310, maxHeight: 340, side: 'below' });
  const activeProfile = profiles.find(p => p.id === selected);
  const source = useMemo(() => activeProfile ? remoteFolderSource(activeProfile) : undefined, [activeProfile]);
  const path = folders[selected] || '';
  const name = customName ?? basename(path);
  const localName = label(window.pilotdeckDesktop ? 'local' : 'server');
  const LocationIcon = activeProfile || !window.pilotdeckDesktop ? Server : Laptop;
  const picker = useWorkspaceFolderPicker(path, folder => {
    setFolders(values => ({ ...values, [selected]: folder }));
    if (!customName?.trim()) setCustomName(undefined);
    setError('');
  });
  const browsing = picker.browserProps.isOpen;
  const creating = busy || clone.isCreating;
  const isBusy = creating || picker.picking;
  const loadProfiles = async () => {
    setLoadingHosts(true); setHostError('');
    try {
      const loaded = await listSshProfiles();
      // A connection created while this request was in flight must remain selected.
      setProfiles(current => [...loaded.filter(profile => !current.some(p => p.id === profile.id)), ...current]);
    }
    catch (error) { setHostError(error instanceof Error ? error.message : String(error)); }
    finally { setLoadingHosts(false); }
  };
  useEffect(() => { void loadProfiles(); }, []);
  useEffect(() => { if (menu) menuRef.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus(); }, [menu, menuRef]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || browsing || menu) return;
      if (event.key === 'Escape' && !isBusy) { event.preventDefault(); if (view !== 'project') setView('project'); else onClose(); }
      if (event.key === 'Tab') {
        const nodes = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]') || []).filter(e => e.getClientRects().length > 0);
        if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes[nodes.length - 1]?.focus(); }
        else if (!event.shiftKey && document.activeElement === nodes[nodes.length - 1]) { event.preventDefault(); nodes[0]?.focus(); }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [browsing, menu, isBusy, view, onClose]);
  const chooseLocation = (id: string) => { setSelected(id); setMenu(false); setError(''); locationButton.current?.focus(); };
  const removeHost = async () => {
    if (!deleting || isBusy) return;
    setBusy(true); setError(''); setReferences([]);
    try {
      const response = await api.delete(`/remote/connections/${encodeURIComponent(deleting.id)}`);
      const result = await response.json();
      if (!response.ok) {
        if (result.code === 'CONNECTION_IN_USE') { setReferences(result.projects); return; }
        throw new Error(result.error || label('deleteHostFailed'));
      }
      setProfiles(list => list.filter(profile => profile.id !== deleting.id));
      setFolders(current => { const next = { ...current }; delete next[deleting.id]; return next; });
      if (selected === deleting.id) setSelected('local');
      setView('project'); setDeleting(undefined);
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  const create = async () => {
    if (isBusy || !path || (selected !== 'local' && !activeProfile)) return;
    setBusy(true); setError('');
    try {
      const projectName = name.trim() || basename(path);
      const project = activeProfile
        ? (await remoteJson<{ project: Record<string, unknown> }>(await api.post('/remote/projects', { connectionId: activeProfile.id, path, name: projectName }))).project
        : await createWorkspaceRequest({ workspaceType: 'existing', path, displayName: projectName });
      onProjectCreated?.(project);
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  return <div className="create-workspace-dialog-overlay">
    <div ref={panel} className={`project-create-dialog create-workspace-dialog${view === 'clone' ? ' project-create-clone' : ''}`} role="dialog" data-dialog-surface aria-modal="true" aria-labelledby="project-create-title" aria-hidden={browsing || undefined}>
      <header className="project-create-header">
        {view !== 'project' && <button type="button" className="project-icon-button" aria-label={label('back')} disabled={isBusy} onClick={() => setView('project')}><ArrowLeft size={20} /></button>}
        <h1 id="project-create-title">{label(view === 'ssh' ? editing ? 'editHostTitle' : 'sshTitle' : view === 'delete' ? 'deleteHostTitle' : view === 'clone' ? 'clone' : 'title')}</h1>
        <button type="button" className="project-icon-button" aria-label={label('close')} disabled={isBusy} onClick={onClose}><X size={20} /></button>
      </header>
      {view === 'ssh' ? <AddSshConnectionForm key={editing?.id || 'new'} profile={editing} onBusyChange={setBusy} onCancel={() => setView('project')} onConnected={profile => {
        setProfiles(list => [...list.filter(p => p.id !== profile.id), profile]); setSelected(profile.id); setView('project');
        if (!editing) void picker.open('ssh');
        else void Promise.resolve(window.refreshProjects?.()).catch(() => {});
      }} />
        : view === 'delete' ? <div className="project-delete-host">
          <p>{label('deleteHostPrompt', { name: deleting?.name })}</p>
          <p className="project-create-hint">{label('deleteHostHint')}</p>
          {!!references.length && <div className="project-create-error" role="alert"><p>{label('hostInUse')}</p><ul>{references.map(project => <li key={project.rootPath}><strong>{project.name}</strong><span>{project.rootPath}</span></li>)}</ul></div>}
          {error && <p className="project-create-error" role="alert">{error}</p>}
          <footer className="project-create-actions"><button type="button" disabled={isBusy} onClick={() => { setError(''); setView('project'); }}>{label('cancel')}</button><button type="button" className="project-create-primary" disabled={isBusy || !!references.length} onClick={() => void removeHost()}>{label('deleteHost')}</button></footer>
        </div>
        : view === 'clone' ? <div className="onboarding-shell"><WorkspaceStep variant="dialog" draft={clone.draft} error={clone.error} progress={clone.progress} isCreating={clone.isCreating} onWorkspacePathChange={clone.setWorkspacePath} onGithubUrlChange={clone.setGithubUrl} onTokenModeChange={clone.setTokenMode} onSelectedGithubTokenChange={clone.setSelectedGithubToken} onNewGithubTokenChange={clone.setNewGithubToken} onCancel={() => setView('project')} onFinish={async () => { try { onProjectCreated?.(await clone.createWorkspace()); } catch { /* Form owns the error. */ } }} /></div>
        : <form onSubmit={event => { event.preventDefault(); void create(); }}>
          <label className="project-name-control"><Folder size={21} /><input autoFocus aria-label={label('name')} placeholder={label('namePlaceholder')} title={label('nameHint')} value={name} maxLength={120} disabled={isBusy} onChange={event => setCustomName(event.target.value)} /></label>
          <h2 className="project-source-title">{label('source')}</h2>
          <section className={`project-source-card${path ? ' has-folder' : ''}`}>
            <button ref={locationButton} type="button" className="project-location-trigger" aria-label={label('location')} aria-haspopup="menu" aria-expanded={menu} disabled={isBusy} onClick={() => setMenu(!menu)}>
              <LocationIcon size={17} /><span>{activeProfile?.name || localName}</span><ChevronDown size={16} />
            </button>
            {path ? <div className="project-selected-folder"><Folder size={27} /><div><strong>{basename(path)}</strong><span title={path}>{path}</span></div><button className="project-icon-button" type="button" aria-label={label('removeFolder')} disabled={isBusy} onClick={() => setFolders(values => ({ ...values, [selected]: '' }))}><X size={16} /></button></div> : null}
            <button type="button" className="project-add-folder" disabled={isBusy || (selected !== 'local' && !activeProfile)} onClick={() => void picker.open(selected === 'local' ? 'local' : 'ssh')}>
              <FolderOpen size={18} />{label(path ? 'changeFolder' : activeProfile ? 'chooseRemoteFolder' : 'chooseFolder')}
            </button>
          </section>
          {!activeProfile && <button type="button" className="project-clone-link" disabled={isBusy} onClick={() => setView('clone')}>{label('clone')}</button>}
          {error && <p className="project-create-error" role="alert">{error}</p>}
          <footer className="project-create-actions"><button type="button" disabled={isBusy} onClick={onClose}>{label('cancel')}</button><button type="submit" className="project-create-primary" disabled={isBusy || !path}>{creating && <Loader2 size={16} className="animate-spin" />}{label(creating ? 'creating' : 'create')}</button></footer>
        </form>}
    </div>
    {menu && createPortal(<div ref={menuRef} className="project-location-menu" style={menuStyle} role="menu" aria-label={label('location')} onKeyDown={event => {
      if (event.key === 'Tab') { event.preventDefault(); setMenu(false); locationButton.current?.focus(); return; }
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role^=menuitem]'));
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'ArrowDown' ? (index + 1) % items.length : event.key === 'ArrowUp' ? (index + items.length - 1) % items.length : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : -1;
      if (next >= 0) { event.preventDefault(); items[next]?.focus(); }
    }}>
      <button type="button" role="menuitemradio" aria-checked={selected === 'local'} onClick={() => chooseLocation('local')}>{window.pilotdeckDesktop ? <Laptop size={19} /> : <Server size={19} />}<span>{localName}</span>{selected === 'local' && <Check size={17} />}</button>
      <p className="project-location-section">{label('remoteDevices')}</p>
      {loadingHosts ? <p className="project-location-empty" role="status">{label('loadingHosts')}</p> : profiles.length === 0 && <p className="project-location-empty">{label('noHosts')}</p>}
      {profiles.map(profile => <div key={profile.id}>
        <div className="project-host-row"><button type="button" role="menuitemradio" aria-checked={selected === profile.id} onClick={() => chooseLocation(profile.id)}><Server size={19} /><span>{profile.name}<small>{profile.host}</small></span>{selected === profile.id && <Check size={17} />}</button>
          <button type="button" role="menuitem" className="project-host-more" aria-label={label('manageHost', { name: profile.name })} aria-expanded={hostActions === profile.id} onClick={() => setHostActions(hostActions === profile.id ? undefined : profile.id)}><MoreHorizontal size={19} /></button></div>
        {hostActions === profile.id && <div className="project-host-actions">
          <button type="button" role="menuitem" onClick={() => { setEditing(profile); setMenu(false); setError(''); setView('ssh'); }}><Pencil size={15} />{label('editHost')}</button>
          <button type="button" role="menuitem" onClick={() => { setDeleting(profile); setMenu(false); setError(''); setReferences([]); setView('delete'); }}><Trash2 size={15} />{label('deleteHost')}</button>
        </div>}
      </div>)}
      {hostError && <button type="button" role="menuitem" title={hostError} onClick={() => void loadProfiles()}>{label('retry')}</button>}
      <button type="button" role="menuitem" className="project-location-add" onClick={() => { setEditing(undefined); setMenu(false); setView('ssh'); }}><Plus size={20} /><span>{label('addHost')}</span></button>
    </div>, panel.current || document.body)}
    {(selected === 'local' || source) && <FolderBrowserModal {...picker.browserProps} source={source} />}
  </div>;
}
