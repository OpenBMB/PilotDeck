// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../../../utils/api';
import { useFileTreeData } from './useFileTreeData';
import { REMOTE_FILES_CHANGED } from '../../app-shell/useRemoteWorkspace';
vi.mock('../../../utils/api', () => ({ api: { getFiles: vi.fn() } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('refreshes only the matching remote project and retains its last valid listing on failure', async () => {
  let files = [{ name: 'first', path: 'first', type: 'file' }];
  vi.mocked(api.getFiles).mockImplementation(async () => ({ ok: true, json: async () => files }) as Response);
  const { result } = renderHook(() => useFileTreeData({ name: 'remote', displayName: 'Remote', fullPath: '/local', location: { kind: 'ssh', rootPath: '/srv', connectionId: 'host' } }));
  await waitFor(() => expect(result.current.files).toHaveLength(1));
  act(() => window.dispatchEvent(new CustomEvent(REMOTE_FILES_CHANGED, { detail: { projectName: 'another-project' } })));
  expect(api.getFiles).toHaveBeenCalledOnce();
  files = [...files, { name: 'external', path: 'external', type: 'file' }];
  act(() => window.dispatchEvent(new CustomEvent(REMOTE_FILES_CHANGED, { detail: { projectName: 'remote' } })));
  await waitFor(() => expect(result.current.files).toHaveLength(2));
  vi.mocked(api.getFiles).mockResolvedValue({ ok: false, status: 503, text: async () => 'SSH unavailable' } as Response);
  act(() => result.current.refreshFiles());
  await waitFor(() => expect(result.current.error).toBe('SSH unavailable'));
  expect(result.current.files).toHaveLength(2);
});
