import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, File, Folder } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { authenticatedFetch } from '../../../utils/api';
import type { ProjectSession } from '../../../types/app';
import { getSessionRequestParams } from '../../../types/app';
import type { CollaborationTaskView } from '../../../../../src/agent/collaboration/presentation';

type Source = 'material' | 'sandbox' | 'project';
type Group = { source: Source; label: string; paths: string[] };

export function workerFileGroups(worker: CollaborationTaskView): Group[] {
  const groups: Group[] = [];
  if (worker.materials.length && (worker.role === 'cloud' || worker.phase === 'prepare')) {
    groups.push({ source: 'material', label: worker.phase === 'prepare' ? 'releasedMaterials' : 'receivedMaterials', paths: worker.materials });
  }
  const published = worker.phase === 'integrate' || worker.phase === 'direct';
  const paths = published ? worker.files : [...worker.files, ...(worker.removed ?? [])];
  if (paths.length) groups.push({ source: published ? 'project' : 'sandbox', label: published ? 'published' : 'sandboxChanges', paths });
  return groups;
}

function FileTree({ paths, prefix = '', removed, onOpen }: {
  paths: string[]; prefix?: string; removed: Set<string>; onOpen?: (path: string) => void;
}) {
  const { t } = useTranslation('chat');
  const folders = new Map<string, string[]>();
  const files: string[] = [];
  for (const path of paths) {
    const remaining = path.slice(prefix.length);
    const slash = remaining.indexOf('/');
    if (slash < 0) files.push(remaining);
    else {
      const name = remaining.slice(0, slash);
      const children = folders.get(name) ?? [];
      children.push(path);
      folders.set(name, children);
    }
  }
  const row = 'flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800';
  return <ul className="min-w-0 text-sm">
    {[...folders.keys()].sort().map(name => <li key={name}><details>
      <summary className={row + ' [[open]>&>svg:first-child]:rotate-90'}><ChevronRight size={12} /><Folder size={15} className="shrink-0 text-neutral-500" /><span className="break-all">{name}/</span></summary>
      <div className="ml-3 border-l pl-2 dark:border-neutral-700">
        <FileTree paths={folders.get(name)!} prefix={prefix + name + '/'} removed={removed} onOpen={onOpen} />
      </div>
    </details></li>)}
    {files.sort().map(name => <li key={name}><button type="button" className={row} title={prefix + name}
      disabled={!onOpen || removed.has(prefix + name)} onClick={() => onOpen?.(prefix + name)}>
      <File size={15} className="shrink-0 text-neutral-500" /><span className="break-all">{name}</span>
      {removed.has(prefix + name) && <span className="text-xs text-neutral-500">{t('collaboration.deletedFile')}</span>}
    </button></li>)}
  </ul>;
}

type Preview = { kind: 'text'; text: string } | { kind: 'image' | 'download'; url: string } | { kind: 'error' };

function SnapshotPreview({ url, path }: { url: string; path: string }) {
  const { t } = useTranslation('chat');
  const [preview, setPreview] = useState<Preview>();
  useEffect(() => {
    const request = new AbortController();
    let objectUrl: string | undefined;
    async function load() {
      const res = await authenticatedFetch(url, { signal: request.signal });
      if (!res.ok) throw new Error();
      const bytes = await res.arrayBuffer();
      if (request.signal.aborted) return;
      const raster = /\.(png|jpe?g|gif|webp)$/i.exec(path)?.[1].toLowerCase();
      if (!raster && !new Uint8Array(bytes).includes(0)) {
        try {
          const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
          setPreview({ kind: 'text', text });
          return;
        } catch { /* A non-UTF-8 file can still be saved. */ }
      }
      const type = raster ? 'image/' + (raster === 'jpg' ? 'jpeg' : raster) : 'application/octet-stream';
      objectUrl = URL.createObjectURL(new Blob([bytes], { type }));
      setPreview({ kind: raster ? 'image' : 'download', url: objectUrl });
    }
    load().catch(() => { if (!request.signal.aborted) setPreview({ kind: 'error' }); });
    return () => { request.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url, path]);
  if (!preview) return <p role="status">{t('collaboration.loadingFile')}</p>;
  if (preview.kind === 'error') return <p role="alert">{t('collaboration.versionUnavailable')}</p>;
  if (preview.kind === 'text') return <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">{preview.text}</pre>;
  return <>{preview.kind === 'image' && <img src={preview.url} alt={path} className="mb-3 max-w-full" />}
    <a className="text-[var(--pd-accent)] underline" href={preview.url} download={path.split('/').at(-1)}>{t('collaboration.saveFile')}</a></>;
}

export function WorkerFiles({ groups, worker, session, projectPath, onProjectFile }: {
  groups: Group[]; worker: CollaborationTaskView; session?: ProjectSession | null; projectPath?: string;
  onProjectFile?: (path: string) => void;
}) {
  const { t } = useTranslation('chat');
  const [selected, setSelected] = useState<{ group: Group; path: string }>();
  const params = new URLSearchParams(getSessionRequestParams(session));
  if (projectPath) params.set('projectPath', projectPath);
  if (selected) {
    params.set('source', selected.group.source);
    params.set('path', selected.path);
  }
  const url = session && selected && `/api/sessions/${encodeURIComponent(session.id)}/subagent/${encodeURIComponent(worker.id)}/file?${params}`;
  return <div className="absolute inset-0 overflow-auto px-4 py-3">
    <div hidden={!!selected}>
      {groups.map(group => <section key={group.source} aria-label={t('collaboration.' + group.label)} className="mb-4">
        <h3 className="mb-1 text-xs font-semibold text-neutral-500">{t('collaboration.' + group.label)}</h3>
        <FileTree paths={group.paths} removed={new Set(group.source === 'sandbox' ? worker.removed : [])}
          onOpen={group.source === 'project' ? onProjectFile : path => setSelected({ group, path })} />
      </section>)}
    </div>
    {selected && <div className="text-sm">
      <button type="button" className="mb-3 inline-flex items-center gap-1 text-xs" onClick={() => setSelected(undefined)}>
        <ChevronLeft size={14} />{t('collaboration.fileList')}
      </button>
      <div className="mb-3 break-all border-b pb-2 dark:border-neutral-700">
        <div className="text-xs text-neutral-500">{t('collaboration.' + selected.group.label)}</div>
        <strong>{selected.path}</strong>
      </div>
      {url ? <SnapshotPreview key={url} url={url} path={selected.path} /> : <p role="alert">{t('collaboration.versionUnavailable')}</p>}
    </div>}
  </div>;
}
