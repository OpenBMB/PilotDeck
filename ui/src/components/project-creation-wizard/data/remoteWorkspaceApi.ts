import { api } from '../../../utils/api';
import type { FolderBrowserSource, FolderPreview, FolderSuggestion } from '../types';

export type SshProfile = { id: string; name: string; host: string; port?: number; identityFile?: string };
export async function remoteJson<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'SSH request failed');
  return data as T;
}
export async function listSshProfiles() {
  const data = await remoteJson<{ connections: SshProfile[] }>(await api.get('/remote/connections'));
  if (!Array.isArray(data.connections)) throw new Error('Invalid SSH connections response.');
  return data.connections;
}
export function remoteFolderSource(profile: SshProfile): FolderBrowserSource {
  const base = `/remote/connections/${encodeURIComponent(profile.id)}`;
  return {
    key: `ssh:${profile.id}`, label: profile.name,
    async browse(path, offset) {
      const page = offset === undefined ? '' : `&offset=${offset}`;
      const data = await remoteJson<{ path: string; entries: FolderSuggestion[]; nextOffset?: number }>(
        await api.get(`${base}/browse?path=${encodeURIComponent(path)}${page}`));
      return { path: data.path, suggestions: data.entries, nextOffset: data.nextOffset };
    },
    async createFolder(path) {
      const split = path.lastIndexOf('/');
      const response = await api.post(`${base}/folders`, { parentPath: path.slice(0, split) || '/', name: path.slice(split + 1) });
      if (response.status === 409) return null;
      return (await remoteJson<{ path: string }>(response)).path;
    },
    async preview(path) { return remoteJson<FolderPreview>(await api.get(`${base}/preview?path=${encodeURIComponent(path)}`)); },
  };
}
