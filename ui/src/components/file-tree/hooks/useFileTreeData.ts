import { useCallback, useEffect, useRef, useState } from 'react';
import { REMOTE_FILES_CHANGED } from '../../app-shell/useRemoteWorkspace';
import { api } from '../../../utils/api';
import type { Project } from '../../../types/app';
import type { FileTreeNode } from '../types/types';

type UseFileTreeDataResult = {
  files: FileTreeNode[];
  loading: boolean;
  error: string | null;
  refreshFiles: () => void;
};

export function useFileTreeData(selectedProject: Project | null): UseFileTreeDataResult {
  const [files, setFiles] = useState<FileTreeNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previousProject = useRef<string>();

  const refreshFiles = useCallback(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (selectedProject?.location?.kind !== 'ssh') return;
    let timer: ReturnType<typeof setTimeout>;
    const changed = (event: Event) => {
      if ((event as CustomEvent).detail?.projectName !== selectedProject.name) return;
      clearTimeout(timer); timer = setTimeout(refreshFiles, 200);
    };
    window.addEventListener(REMOTE_FILES_CHANGED, changed);
    return () => { clearTimeout(timer); window.removeEventListener(REMOTE_FILES_CHANGED, changed); };
  }, [selectedProject?.name, selectedProject?.location?.kind, refreshFiles]);

  useEffect(() => {
    const projectName = selectedProject?.name;

    if (!projectName) {
      setFiles([]);
      setLoading(false);
      setError(null);
      return;
    }

    if (previousProject.current !== projectName) { setFiles([]); previousProject.current = projectName; }

    // Abort previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    // Track mount state so aborted or late responses do not enqueue stale state updates.
    let isActive = true;

    const fetchFiles = async () => {
      if (isActive) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await api.getFiles(projectName, { signal: abortControllerRef.current!.signal });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('File fetch failed:', response.status, errorText);
          if (isActive) {
            setError(errorText || `HTTP ${response.status}`);
          }
          return;
        }

        const data = (await response.json()) as FileTreeNode[];
        if (isActive) {
          setFiles(data);
        }
      } catch (error) {
        if ((error as { name?: string }).name === 'AbortError') {
          return;
        }

        console.error('Error fetching files:', error);
        if (isActive) {
          setError(String(error instanceof Error ? error.message : error));
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    void fetchFiles();

    return () => {
      isActive = false;
      abortControllerRef.current?.abort();
    };
  }, [selectedProject?.name, refreshKey]);

  return {
    files,
    loading,
    error,
    refreshFiles,
  };
}
