import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../utils/api';
import type { CodeEditorFile } from '../code-editor/types/types';
import type { OfficeSaveResult } from './types';

type UseOfficeDocumentParams = {
  file: CodeEditorFile;
  projectName?: string;
};

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
};

/** SHA-256 hex digest of the given bytes (Web Crypto, browser-side). */
const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  // TS 5.7+ types Uint8Array<ArrayBufferLike>; digest wants an ArrayBuffer.
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
};

/**
 * Loads an office document's bytes, tracks the sha256 the bytes were loaded
 * at, and persists viewer-serialized edits through the documents write lane.
 *
 * Editing happens entirely inside the viewers; this hook only owns the byte
 * round-trip and the concurrent-edit guard. `baseSha256` is required by the
 * server: a 412 means the file on disk changed since load (conflict state,
 * which the shell resolves via reload() or forceSave()).
 */
export const useOfficeDocument = ({ file, projectName }: UseOfficeDocumentParams) => {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [sha256, setSha256] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [version, setVersion] = useState(0);
  const filePath = file.path;

  // Bytes the user tried to save when a 412 hit, so "overwrite anyway" can
  // retry them without the viewer re-serializing.
  const pendingBytesRef = useRef<Uint8Array | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadError(null);
      setConflict(false);
      pendingBytesRef.current = null;
      try {
        if (!projectName) {
          throw new Error('Missing project identifier');
        }
        const blobResponse = await api.readFileBlob(projectName, filePath);
        if (!blobResponse.ok) {
          throw new Error(`Failed to load document: ${blobResponse.status} ${blobResponse.statusText}`);
        }
        const blob = await blobResponse.blob();
        const buffer = new Uint8Array(await blob.arrayBuffer());
        if (cancelled) return;
        setBytes(buffer);
        setSha256(await sha256Hex(buffer));
      } catch (error) {
        if (cancelled) return;
        console.error('Error loading office document:', error);
        setLoadError(getErrorMessage(error));
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [filePath, projectName, version]);

  const reload = useCallback(() => {
    setSaveError(null);
    setVersion((previous) => previous + 1);
  }, []);

  /**
   * Persist viewer-serialized bytes. `force` re-reads the current on-disk sha
   * first (the user chose "overwrite anyway" after a conflict) so the write
   * lands on the latest version instead of failing the guard again.
   */
  const save = useCallback(
    async (nextBytes: Uint8Array, options?: { force?: boolean }): Promise<OfficeSaveResult> => {
      if (!projectName || !sha256) {
        setSaveError('Missing project identifier or document hash');
        return 'error';
      }
      setSaving(true);
      setSaveError(null);
      try {
        let baseSha = sha256;
        if (options?.force) {
          const currentResponse = await api.readFileBlob(projectName, filePath);
          if (!currentResponse.ok) {
            throw new Error(`Failed to re-read document: ${currentResponse.status}`);
          }
          const currentBytes = new Uint8Array(await (await currentResponse.blob()).arrayBuffer());
          baseSha = await sha256Hex(currentBytes);
        }
        const response = await api.writeDocument(projectName, filePath, nextBytes, baseSha);
        if (response.status === 412) {
          pendingBytesRef.current = nextBytes;
          setConflict(true);
          return 'conflict';
        }
        if (!response.ok) {
          let message = `Save failed: ${response.status}`;
          try {
            const data = await response.json();
            if (data?.error) {
              message = data.error;
            }
          } catch {
            // keep the generic message
          }
          throw new Error(message);
        }
        const data = (await response.json()) as { sha256?: string };
        if (data.sha256) {
          setSha256(data.sha256);
        }
        setConflict(false);
        pendingBytesRef.current = null;
        setSaveSuccess(true);
        window.setTimeout(() => setSaveSuccess(false), 2500);
        return 'saved';
      } catch (error) {
        console.error('Error saving office document:', error);
        setSaveError(getErrorMessage(error));
        return 'error';
      } finally {
        setSaving(false);
      }
    },
    [filePath, projectName, sha256],
  );

  /** Retry the bytes that hit a 412, against the current on-disk version. */
  const forceSave = useCallback(
    async (): Promise<OfficeSaveResult> => {
      const pending = pendingBytesRef.current;
      if (!pending) {
        return 'error';
      }
      return save(pending, { force: true });
    },
    [save],
  );

  const clearConflict = useCallback(() => {
    setConflict(false);
    pendingBytesRef.current = null;
  }, []);

  return {
    bytes,
    sha256,
    loading,
    loadError,
    saving,
    saveError,
    saveSuccess,
    conflict,
    version,
    reload,
    save,
    forceSave,
    clearConflict,
  };
};