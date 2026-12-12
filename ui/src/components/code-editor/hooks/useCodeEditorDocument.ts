import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../../utils/api';
import type { CodeEditorFile } from '../types/types';
import { isBinaryFile } from '../utils/binaryFile';
import { REMOTE_FILES_CHANGED } from '../../app-shell/useRemoteWorkspace';

type UseCodeEditorDocumentParams = {
  file: CodeEditorFile;
  projectPath?: string;
};

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
};

type PendingSave = { requested: string; done?: Promise<void> };

async function writeDocument(project: string, path: string, content: string, hash: string | undefined, previous: string) {
  const response = hash
    ? await api.saveFile(project, path, content, hash)
    : await api.saveFile(project, path, content, undefined, previous);

  if (!response.ok) {
    const contentType = response.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      const errorData = await response.json();
      throw new Error(errorData.error || `Save failed: ${response.status}`);
    }

    const textError = await response.text();
    console.error('Non-JSON error response:', textError);
    throw new Error(`Save failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export const useCodeEditorDocument = ({ file, projectPath }: UseCodeEditorDocumentParams) => {
  const { t } = useTranslation('common');
  // `content` is the editor's authoritative buffer. We never put an error
  // placeholder in here — if a load fails, the surface is hidden and the
  // user sees an error panel instead. Otherwise a stray Ctrl+S would
  // persist the placeholder text and overwrite the user's real file.
  const [content, setContent] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const savedHash = useRef<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [saving, setSaving] = useState(false);
  const pendingSave = useRef<PendingSave | null>(null);
  const successTimer = useRef<ReturnType<typeof setTimeout>>();
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isBinary, setIsBinary] = useState(false);
  const fileProjectName = file.projectName ?? projectPath;
  const filePath = file.path;
  const fileDiffNewString = file.diffInfo?.new_string;
  const fileDiffOldString = file.diffInfo?.old_string;
  const renamedFromPath = file.renamedFromPath;
  const loadedFilePathRef = useRef(filePath);
  const [loadedDocument, setLoadedDocument] = useState<{ path: string; projectName: string | undefined } | null>(null);
  const liveBuffer = useRef({ content, savedContent, loading, saving });
  liveBuffer.current = { content, savedContent, loading, saving };
  useEffect(() => {
    if (file.diffInfo || isBinary || !fileProjectName) return;
    let cancelled = false, timer: ReturnType<typeof setTimeout>;
    const changed = (event: Event) => {
      if ((event as CustomEvent).detail?.projectName !== fileProjectName) return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const before = liveBuffer.current;
        if (before.loading || before.saving || before.content !== before.savedContent) return;
        try {
          const response = await api.readFile(fileProjectName, filePath);
          if (!response.ok) return;
          const data = await response.json(), current = liveBuffer.current;
          // A remote event must never overwrite a draft typed while this read was in flight.
          if (cancelled || current.loading || current.saving || current.content !== before.content || current.content !== current.savedContent) return;
          setContent(data.content ?? ''); setSavedContent(data.content ?? ''); savedHash.current = data.hash;
        } catch { /* Keep the current buffer; explicit reload/save still surfaces failures. */ }
      }, 300);
    };
    window.addEventListener(REMOTE_FILES_CHANGED, changed);
    return () => { cancelled = true; clearTimeout(timer); window.removeEventListener(REMOTE_FILES_CHANGED, changed); };
  }, [fileProjectName, filePath, file.diffInfo, isBinary]);

  // A preview tab reuses its editor while following links. A write can still
  // finish on disk, but its response belongs only to the document that sent it.
  useEffect(() => {
    setSaving(false);
    setSaveError(null);
    setSaveSuccess(false);
    return () => {
      pendingSave.current = null;
      clearTimeout(successTimer.current);
    };
  }, [fileProjectName, filePath, file.diffInfo, reloadToken]);

  useEffect(() => {
    const previousFilePath = loadedFilePathRef.current;
    loadedFilePathRef.current = filePath;
    if (renamedFromPath === previousFilePath && previousFilePath !== filePath) {
      setLoadedDocument({ path: filePath, projectName: fileProjectName });
      return undefined;
    }

    let cancelled = false;

    const loadFileContent = async () => {
      try {
        setLoading(true);
        savedHash.current = undefined;
        setLoadError(null);
        setIsBinary(false);

        if (isBinaryFile(file.name)) {
          if (cancelled) return;
          setContent('');
          setSavedContent('');
          setIsBinary(true);
          setLoading(false);
          return;
        }

        // Diff payload may already include full old/new snapshots, so avoid disk read.
        if (file.diffInfo && fileDiffNewString !== undefined && fileDiffOldString !== undefined) {
          if (cancelled) return;
          setContent(fileDiffNewString);
          setSavedContent(fileDiffNewString);
          setLoading(false);
          return;
        }

        if (!fileProjectName) {
          throw new Error('Missing project identifier');
        }

        const response = await api.readFile(fileProjectName, filePath);
        if (!response.ok) {
          throw new Error(`Failed to load file: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        if (cancelled) return;
        const nextContent = data.content ?? '';
        setContent(nextContent);
        setSavedContent(nextContent);
        savedHash.current = data.hash;
      } catch (error) {
        if (cancelled) return;
        const message = getErrorMessage(error);
        console.error('Error loading file:', error);
        // IMPORTANT: do not pour the error message into `content`. A previous
        // version of this code did `setContent('// Error loading file: ...')`
        // which silently became user-editable buffer content and got persisted
        // back to disk on the next save, destroying the real file.
        setLoadError(message);
      } finally {
        if (!cancelled) {
          setLoadedDocument({ path: filePath, projectName: fileProjectName });
          setLoading(false);
        }
      }
    };

    loadFileContent();

    return () => {
      cancelled = true;
    };
  }, [file.diffInfo, file.name, fileDiffNewString, fileDiffOldString, filePath, fileProjectName, reloadToken, renamedFromPath]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const loaded = loadedDocument?.path === filePath && loadedDocument.projectName === fileProjectName;
  const handleSave = useCallback(async () => {
    if (isBinary) return;
    // Guard against persisting a buffer that was never successfully loaded.
    // Without this, a transient read failure followed by Ctrl+S would write
    // empty/stale content to disk.
    if (loading || !loaded) {
      setSaveError(t('common:uiText.fileLoading'));
      return;
    }
    if (loadError) {
      setSaveError(t('common:uiText.fileLoadBeforeSave'));
      return;
    }

    // Only explicit save requests can replace the queued snapshot. Ordinary
    // typing while a write is in flight must stay local and dirty.
    if (pendingSave.current) {
      pendingSave.current.requested = content;
      return pendingSave.current.done;
    }
    const save: PendingSave = { requested: content };
    pendingSave.current = save;
    clearTimeout(successTimer.current);
    setSaveSuccess(false);
    setSaving(true);
    setSaveError(null);

    const flush = async () => {
      try {
        if (!fileProjectName) throw new Error('Missing project identifier');
        let previous = savedContent;
        do {
          const next = save.requested;
          const saved = await writeDocument(fileProjectName, filePath, next, savedHash.current, previous);
          if (pendingSave.current !== save) return;
          savedHash.current = saved.hash;
          setSavedContent(next);
          previous = next;
        } while (save.requested !== previous);

        setSaveSuccess(true);
        successTimer.current = setTimeout(() => setSaveSuccess(false), 2000);
      } catch (error) {
        if (pendingSave.current !== save) return;
        const message = getErrorMessage(error);
        console.error('Error saving file:', error);
        setSaveError(message);
      } finally {
        if (pendingSave.current === save) {
          pendingSave.current = null;
          setSaving(false);
        }
      }
    };
    save.done = flush();
    return save.done;
  }, [content, savedContent, filePath, fileProjectName, isBinary, loaded, loadError, loading, t]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = file.name;

    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    URL.revokeObjectURL(url);
  }, [content, file.name]);

  return {
    content,
    setContent,
    loading,
    contentReady: loaded && !loading && !loadError,
    loadError,
    reload,
    saving,
    saveSuccess: saveSuccess && content === savedContent,
    saveError,
    isBinary,
    // Undoing to the old disk contents during a write still needs a live
    // buffer until the final write succeeds or reports its error.
    isDirty: !loading && !loadError && !isBinary && (saving || content !== savedContent),
    projectName: fileProjectName,
    handleSave,
    handleDownload,
  };
};
