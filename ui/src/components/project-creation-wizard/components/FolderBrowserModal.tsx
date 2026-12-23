import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Clock, Eye, EyeOff, FileText, Folder, FolderPlus, HardDrive, Home, Loader2, RefreshCw, Search, Server, Star, X } from 'lucide-react';
import type { FolderBrowserSource, FolderPreview, FolderSuggestion } from '../types';
import { useAuth } from '../../auth/context/AuthContext';
import { browseFilesystemFolders, createFolderInFilesystem } from '../data/workspaceApi';
import { getParentPath, joinFolderPath } from '../utils/pathUtils';
import { isImeEnterEvent } from '../../../utils/ime';
import './FolderBrowserModal.css';

type Props = { isOpen: boolean; selectFile?: boolean; initialPath?: string; source?: FolderBrowserSource; autoAdvanceOnSelect: boolean; onClose: () => void; onFolderSelected: (path: string, advance: boolean) => void };
type Column = Awaited<ReturnType<FolderBrowserSource['browse']>>;
type Preferences = { recent: string[]; favorites: string[] };
const basename = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path;
const ancestors = (path: string) => {
  const paths: string[] = [];
  let item: string | null = path;
  while (item && !paths.includes(item)) { paths.unshift(item); item = getParentPath(item); }
  return paths;
};
function readPreferences(key: string): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    const paths = (value: unknown) => Array.isArray(value) ? value.filter((p): p is string => typeof p === 'string').slice(0, 12) : [];
    return { recent: paths(data.recent), favorites: paths(data.favorites) };
  } catch { return { recent: [], favorites: [] }; }
}

export default function FolderBrowserModal(props: Props) {
  return props.isOpen ? <FolderPicker key={props.source?.key || 'local'} {...props} /> : null;
}

function FolderPicker({ initialPath, selectFile = false, source, autoAdvanceOnSelect, onClose, onFolderSelected }: Props) {
  const { t } = useTranslation();
  const label = (key: string) => t(`projectWizard.folderBrowser.${key}`);
  const { user } = useAuth();
  const storageKey = `pilotdeck.folder-picker.v1:${user?.id ?? 'local'}${source ? `:${source.key}` : ''}`;
  const [preferences, setPreferences] = useState(() => readPreferences(storageKey));
  const [columns, setColumns] = useState<Column[]>([]);
  const [home, setHome] = useState<Column>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState(false);
  const [editingPath, setEditingPath] = useState(false);
  const [address, setAddress] = useState('');
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const newFolderFormId = useId();
  const newFolderButton = useRef<HTMLButtonElement>(null);
  const newFolderInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (createError && !creating) newFolderInput.current?.focus();
  }, [createError, creating]);
  const editFolder = (value: string | null) => {
    setNewFolder(value);
    setCreateError('');
  };
  const [selectedFile, setSelectedFile] = useState('');
  const [preview, setPreview] = useState<FolderPreview>();
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const previewSequence = useRef(0);
  const [history, setHistory] = useState<{ paths: string[]; index: number }>({ paths: [], index: -1 });
  const cache = useRef(new Map<string, Column>());
  const sequence = useRef(0);
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const breadcrumbs = useRef<HTMLElement>(null);
  const focusAfterNavigation = useRef<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const current = columns[columns.length - 1];
  const currentPath = current?.path || '';
  const titleId = useId();
  const cancelDraft = () => {
    editFolder(null);
    newFolderButton.current?.focus();
  };
  const dismiss = () => {
    if (creating) return;
    if (newFolder !== null) cancelDraft();
    else onClose();
  };
  const latest = useRef(dismiss);
  latest.current = dismiss;
  const root = current?.rootsPath || '/';
  const driveView = currentPath === current?.rootsPath || current?.suggestions.some(f => f.type === 'drive');

  const persist = (next: Preferences) => {
    setPreferences(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Browsing works without storage. */ }
  };
  const read = async (path: string) => {
    const saved = cache.current.get(path);
    if (saved) return saved;
    const data = source ? await source.browse(path) : await browseFilesystemFolders(path, true, selectFile);
    cache.current.set(path, data); cache.current.set(data.path, data);
    if (cache.current.size > 48) cache.current.delete(cache.current.keys().next().value!);
    return data;
  };
  const loadMore = async (column: Column) => {
    if (!source || column.nextOffset === undefined || busy) return;
    const request = ++sequence.current;
    setBusy(true); setError('');
    try {
      const page = await source.browse(column.path, column.nextOffset);
      if (request !== sequence.current) return;
      if (page.path !== column.path) throw new Error('Directory changed.');
      const entries = new Map(column.suggestions.map(item => [item.path, item]));
      for (const item of page.suggestions) entries.set(item.path, item);
      const merged = { ...page, suggestions: Array.from(entries.values()) };
      for (const [key, saved] of cache.current) if (saved.path === column.path) cache.current.set(key, merged);
      setColumns(previous => previous.map(item => item.path === column.path ? merged : item));
      setHome(previous => previous?.path === column.path ? merged : previous);
    } catch {
      if (request === sequence.current) setError(t('projectWizard.folderBrowser.failedPath', { path: column.path }));
    } finally { if (request === sequence.current) setBusy(false); }
  };
  const navigate = async (path: string, parentColumns?: Column[], historyIndex?: number) => {
    if (creating) return false;
    const request = ++sequence.current;
    previewSequence.current++; setPreview(undefined); setSelectedFile(''); setPreviewBusy(false); setPreviewError('');
    setBusy(true); setError('');
    try {
      const data = await read(path);
      if (sequence.current !== request) return false;
      if (source && path === '~') setHome(data);
      let next = parentColumns;
      if (!next) {
        const parent = getParentPath(data.path);
        try { next = parent ? [await read(parent)] : []; } catch { next = []; }
      }
      if (sequence.current !== request) return false;
      // A symlink can resolve to this column or an ancestor. Keep one column
      // per canonical directory, both for navigation and React's keyed rows.
      const parents = next ?? [];
      const ancestor = parents.findIndex(column => column.path === data.path);
      setColumns([...(ancestor < 0 ? parents : parents.slice(0, ancestor)), data]); setSearch(''); setEditingPath(false); setAddress(data.path); editFolder(null);
      setHistory(previous => historyIndex !== undefined ? { ...previous, index: historyIndex } : previous.paths[previous.index] === data.path ? previous : { paths: [...previous.paths.slice(0, previous.index + 1), data.path], index: previous.index + 1 });
      return true;
    } catch {
      if (sequence.current === request) {
        setError(source ? t('projectWizard.folderBrowser.failedPath', { path }) : label('loadFailed'));
        // Keep the displayed path and listing together after a failed navigation.
        setAddress(currentPath); setEditingPath(false);
      }
      return false;
    } finally { if (sequence.current === request) setBusy(false); }
  };
  // Capture the starting location once. Browsing changes the recent list
  // and must not restart navigation or restore focus on each render.
  const [initial] = useState(() => ({
    preferred: initialPath?.trim() || preferences.recent[0], source, navigate, read, label,
    invalidate: () => { sequence.current++; previewSequence.current++; },
  }));
  useEffect(() => {
    let active = true;
    const initialSequence = sequence.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    searchInput.current?.focus();
    const { preferred, source, navigate, read, label } = initial;
    const start = async () => {
      if (source && preferred) {
        // Direct navigation must work even when the home directory cannot be listed.
        setHome({ path: '~', suggestions: [] });
        if (await navigate(preferred) || !active || sequence.current !== initialSequence + 1) return;
        await navigate('~', []);
        return;
      }
      const data = await read('~');
      if (!active || sequence.current !== initialSequence) return;
      setHome(data);
      const ok = await navigate(preferred || data.path);
      if (!ok && active && sequence.current === initialSequence + 1) await navigate(data.path, []);
    };
    void start().catch(() => {
      if (active && sequence.current === initialSequence) { setBusy(false); setError(label('loadFailed')); }
    });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation();
        latest.current();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l') {
        event.preventDefault(); setEditingPath(true);
      }
      if (event.key === 'Tab') {
        const all = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') || []).filter(e => e.getClientRects().length > 0);
        const first = all[0], last = all[all.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => { active = false; initial.invalidate(); document.removeEventListener('keydown', keydown); if (previousFocus?.isConnected) previousFocus.focus(); };
  }, [initial]);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
    if (focusAfterNavigation.current === currentPath) {
      const column = scroller.current?.querySelector<HTMLElement>('.is-current');
      (column?.querySelector<HTMLElement>('.folder-picker-entries button') || column)?.focus();
      focusAfterNavigation.current = null;
    }
  }, [columns, currentPath]);
  useEffect(() => {
    if (breadcrumbs.current) breadcrumbs.current.scrollLeft = breadcrumbs.current.scrollWidth;
  }, [currentPath, editingPath]);

  const name = newFolder?.trim() || '';
  const validName = !!name && name !== '.' && name !== '..' && !/[\\/\0\r\n]/.test(name);
  const target = validName ? joinFolderPath(currentPath, name) : '';
  const creatingForSelection = !selectFile && newFolder !== null;
  const displayedPath = (creatingForSelection && target) || selectedFile || currentPath;
  const unavailable = !currentPath || busy || creating || !!driveView || !!error;
  const canCreate = !unavailable && !!target;
  const canChoose = !unavailable && (!selectFile || !!selectedFile);

  const choose = (directory: string) => {
    persist({ ...preferences, recent: [directory, ...preferences.recent.filter(p => p !== directory)].slice(0, 8) });
    onFolderSelected(selectFile ? selectedFile : directory, autoAdvanceOnSelect);
  };
  const create = async () => {
    if (!canCreate) return;
    // Listings are cached and paginated. Only the exclusive mkdir knows if the name is still taken.
    const request = ++sequence.current;
    setCreating(true); setCreateError('');
    let path: string | null;
    try {
      path = source ? await source.createFolder(target) : await createFolderInFilesystem(target);
      if (request !== sequence.current) return;
      if (!path) {
        setCreateError(label(path === null ? 'alreadyExists' : 'createFailed'));
        return;
      }
      cache.current.clear();
      if (selectFile) await navigate(path);
    } catch {
      if (request === sequence.current) setCreateError(label('createFailed'));
      return;
    } finally { setCreating(false); }
    if (!selectFile) choose(path);
  };
  const openFile = async (file: FolderSuggestion, columnIndex: number) => {
    if (busy || (!source && !selectFile)) return;
    if (columnIndex < columns.length - 1 && !await navigate(columns[columnIndex].path, columns.slice(0, columnIndex))) return;
    if (selectFile) { setSelectedFile(file.path); return; }
    if (!source) return;
    const request = ++previewSequence.current;
    setPreview({ name: file.name, path: file.path, size: file.size ?? 0, kind: 'unavailable' });
    setPreviewBusy(true); setPreviewError('');
    try { const data = await source.preview(file.path); if (request === previewSequence.current) setPreview(data); }
    catch { if (request === previewSequence.current) setPreviewError(label('previewFailed')); }
    finally { if (request === previewSequence.current) setPreviewBusy(false); }
  };
  const shortcut = (path: string, name: string, icon: React.ReactNode) => <button key={path} type="button" className={currentPath === path ? 'is-selected' : ''} title={path} disabled={creating} onClick={() => void navigate(path)}>{icon}<span>{name}</span></button>;
  const common = home?.suggestions.filter(f => ['desktop', 'documents', 'downloads', 'workspace', 'projects', '桌面', '文档', '下载'].includes(f.name.toLowerCase())) || [];
  const toolbarButton = (key: string, icon: React.ReactNode, action: () => void, disabled = false, pressed?: boolean, ref?: React.Ref<HTMLButtonElement>) => <button ref={ref} type="button" title={label(key)} aria-label={label(key)} aria-pressed={pressed} onClick={action} disabled={disabled || creating}>{icon}</button>;

  return createPortal(<div data-modal-overlay className="folder-picker-overlay">
    <div ref={panel} className={`folder-picker${source ? ' folder-picker-remote' : ''}`} role="dialog" data-dialog-surface aria-modal="true" aria-labelledby={titleId} onKeyDown={event => {
      if (event.altKey && event.key === 'ArrowUp' && currentPath && !creating) { event.preventDefault(); const parent = getParentPath(currentPath); if (parent) void navigate(parent); }
    }}>
      <header className="folder-picker-header">{source ? <Server size={19} /> : <Folder size={19} />}<h2 id={titleId}>{label(selectFile ? 'fileTitle' : source ? 'remoteTitle' : 'title')}{source && <small>{source.label}</small>}</h2>{toolbarButton('close', <X />, onClose)}</header>
      <div className="folder-picker-toolbar">
        <div className="folder-picker-navigation">
          {toolbarButton('back', <ArrowLeft />, () => void navigate(history.paths[history.index - 1], undefined, history.index - 1), history.index <= 0 || busy)}
          {toolbarButton('forward', <ArrowRight />, () => void navigate(history.paths[history.index + 1], undefined, history.index + 1), history.index >= history.paths.length - 1 || busy)}
          {toolbarButton('up', <ArrowUp />, () => { const parent = getParentPath(currentPath); if (parent) void navigate(parent); }, !currentPath || !getParentPath(currentPath) || busy)}
        </div>
        <div className="folder-picker-address">
          {editingPath ? <input aria-label={label('address')} value={address} autoFocus onFocus={e => e.target.select()} onChange={e => setAddress(e.target.value)} onKeyDown={e => {
            if (e.key === 'Enter' && !isImeEnterEvent(e) && address.trim()) void navigate(address.trim());
            if (e.key === 'Escape') { e.stopPropagation(); setEditingPath(false); setAddress(currentPath); }
          }} /> : <nav ref={breadcrumbs} aria-label={label('path')}>
            {ancestors(currentPath).map((path, i) => <span key={path}>{i > 0 && <ChevronRight size={12} />}<button disabled={creating} title={path} onClick={() => void navigate(path)}>{basename(path)}</button></span>)}
            <button className="folder-picker-edit-path" onClick={() => { setAddress(currentPath); setEditingPath(true); }} title={label('address')} aria-label={label('address')}>…</button>
          </nav>}
        </div>
        <label className="folder-picker-search"><Search size={15} /><input ref={searchInput} aria-label={label('search')} placeholder={label('search')} value={search} onChange={e => setSearch(e.target.value)} /></label>
        {toolbarButton(hidden ? 'hideHidden' : 'showHidden', hidden ? <Eye /> : <EyeOff />, () => setHidden(!hidden), false, hidden)}
        {toolbarButton('refresh', <RefreshCw />, () => { cache.current.clear(); void navigate(currentPath); }, busy || !currentPath)}
        {toolbarButton('createFolder', <FolderPlus />, () => editFolder(newFolder === null ? '' : null), unavailable && newFolder === null, undefined, newFolderButton)}
      </div>
      <div className="folder-picker-content">
        <aside className="folder-picker-shortcuts">
          <h3>{label('locations')}</h3>
          {home && shortcut(home.path, label('home'), <Home />)}
          {common.map(f => shortcut(f.path, f.name, <Folder />))}
          {shortcut(root, label(current?.rootsPath ? 'drives' : 'filesystem'), <HardDrive />)}
          <h3>{label('favorites')}</h3>
          {preferences.favorites.map(path => shortcut(path, basename(path), <Star />))}
          <h3>{label('recent')}</h3>
          {preferences.recent.map(path => shortcut(path, basename(path), <Clock />))}
        </aside>
        <main className="folder-picker-main">
          {newFolder !== null && <form id={newFolderFormId} className="folder-picker-new" onSubmit={e => { e.preventDefault(); e.stopPropagation(); void create(); }}>
            <FolderPlus size={17} />
            <input ref={newFolderInput} aria-label={label('newFolderName')} autoFocus placeholder={label('newFolderName')} value={newFolder}
              disabled={creating} onChange={e => editFolder(e.target.value)}
              onKeyDown={e => { if (isImeEnterEvent(e)) e.preventDefault(); }} />
            {selectFile && <button type="submit" disabled={!canCreate}>{label('create')}</button>}
            <button type="button" disabled={creating} onClick={cancelDraft} aria-label={label('cancel')}><X size={16} /></button>
          </form>}
          {(error || createError) && <p className="folder-picker-error" role="alert">{error || createError}</p>}
          <div ref={scroller} className="folder-picker-columns" aria-busy={busy}>
            {columns.map((column, index) => {
              const last = index === columns.length - 1;
              const folders = column.suggestions.filter(f => (hidden || !f.name.startsWith('.')) && (!last || f.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))).sort((a, b) => Number(b.type === 'directory' || !b.type) - Number(a.type === 'directory' || !a.type) || a.name.localeCompare(b.name, undefined, { numeric: true }));
              return <section key={column.path} tabIndex={-1} className={`folder-picker-column${last ? ' is-current' : ''}`} aria-label={column.path}>
                <div className="folder-picker-column-title" title={column.path}>{basename(column.path)}</div>
                <div className="folder-picker-entries" onKeyDown={e => {
                  const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
                  const focused = buttons.indexOf(document.activeElement as HTMLButtonElement);
                  const next = e.key === 'ArrowDown' ? Math.min(focused + 1, buttons.length - 1) : e.key === 'ArrowUp' ? Math.max(focused - 1, 0) : e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : -1;
                  if (next >= 0) { e.preventDefault(); buttons[next]?.focus(); }
                  if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); const target = scroller.current?.children[index - 1]?.querySelector<HTMLButtonElement>('button[aria-current=true]'); target?.focus(); }
                  if ((e.key === 'ArrowRight' || e.key === 'Enter') && focused >= 0 && !isImeEnterEvent(e)) {
                    e.preventDefault(); focusAfterNavigation.current = folders[focused]?.path ?? null; buttons[focused].click();
                  }
                }}>
                  {folders.map(folder => {
                    const isFile = folder.type === 'file' || folder.type === 'other';
                    return <button type="button" key={folder.path} title={folder.path} aria-current={columns[index + 1]?.path === folder.path || selectedFile === folder.path || preview?.path === folder.path ? 'true' : undefined} disabled={creating || (isFile && ((!source && !selectFile) || busy))} onClick={() => { if (isFile) void openFile(folder, index); else void navigate(folder.path, columns.slice(0, index + 1)); }}>
                      {isFile ? <FileText /> : folder.type === 'drive' ? <HardDrive /> : <Folder />}<span>{folder.name}</span>{!isFile && <ChevronRight className="folder-picker-chevron" />}
                    </button>;
                  })}
                  {column.nextOffset !== undefined && <button type="button" disabled={busy || creating} onClick={() => void loadMore(column)}>
                    <span>{label('loadMoreEntries')}</span>
                  </button>}
                  {!folders.length && column.nextOffset === undefined && <p className="folder-picker-empty">{label(search && last ? 'noMatches' : source || selectFile ? 'emptyDirectory' : 'noSubfolders')}</p>}
                </div>
              </section>;
            })}
            {busy && <div className="folder-picker-loading" role="status" aria-label={label('loading')}><Loader2 className="animate-spin" size={20} /></div>}
          </div>
        </main>
        {source && <aside className="folder-picker-preview" aria-label={label('preview')}>
          <header><FileText size={16} /><span>{preview?.name || label('preview')}</span></header>
          {preview && <small>{new Intl.NumberFormat().format(preview.size)} B</small>}
          {previewBusy ? <div className="folder-picker-preview-placeholder" role="status"><Loader2 size={22} className="animate-spin" /></div>
            : previewError ? <p role="alert">{previewError}</p>
            : preview?.kind === 'text' ? <><pre tabIndex={0}>{preview.content}</pre>{preview.truncated && <small>{label('previewTruncated')}</small>}</>
            : preview?.kind === 'image' ? <img src={preview.content} alt={preview.name} />
            : <div className="folder-picker-preview-placeholder"><FileText size={32} /><p>{label(preview ? 'previewUnavailable' : 'previewHint')}</p></div>}
        </aside>}
      </div>
      <footer className="folder-picker-footer">
        <div className="folder-picker-selection"><span>{label('path')}</span><code data-current-path title={displayedPath}>{displayedPath || '—'}</code>
          {toolbarButton(preferences.favorites.includes(currentPath) ? 'unfavorite' : 'favorite', <Star fill={preferences.favorites.includes(currentPath) ? 'currentColor' : 'none'} />, () => persist({ ...preferences, favorites: preferences.favorites.includes(currentPath) ? preferences.favorites.filter(p => p !== currentPath) : [...preferences.favorites, currentPath].slice(-12) }), !currentPath || !!driveView || creatingForSelection)}
        </div>
        <div className="folder-picker-actions">
          <button type="button" disabled={creating} onClick={onClose}>{label('cancel')}</button>
          <button className="folder-picker-confirm" type={creatingForSelection ? 'submit' : 'button'}
            form={creatingForSelection ? newFolderFormId : undefined}
            disabled={creatingForSelection ? !canCreate : !canChoose}
            onClick={creatingForSelection ? undefined : () => choose(currentPath)}>
            {label(selectFile ? 'useThisFile' : 'useThisFolder')}
          </button>
        </div>
      </footer>
    </div>
  </div>, document.body);
}
