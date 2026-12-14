import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { OfficeSaveResult } from './types';

type XlsxPreviewProps = {
  bytes: Uint8Array;
  fileName: string;
  version: number;
  /** Persist viewer-serialized bytes; resolves with the save outcome. */
  onSaveBytes: (bytes: Uint8Array) => Promise<OfficeSaveResult>;
  onDirtyChange: (dirty: boolean) => void;
};

export type OfficeEditorHandle = {
  /** Trigger the viewer's save (serialize + persist + mark clean). */
  save: () => Promise<OfficeSaveResult>;
};

type EditorBinding = {
  destroy?: () => void;
  save?: () => Promise<Blob>;
  markClean?: () => void;
  dirty?: boolean;
};

/**
 * Editable XLSX surface via xlsx-vanilla-viewer (bytes are accepted directly
 * by its EditorProps). Lazy-imported to keep the bundle lean. File > Save /
 * Ctrl+S routes to the host `storage.save()` hook, which persists through the
 * documents write lane; the viewer recalculates formulas on save.
 */
const XlsxPreview = forwardRef<OfficeEditorHandle, XlsxPreviewProps>(function XlsxPreview(
  { bytes, fileName, version, onSaveBytes, onDirtyChange },
  ref,
) {
  const { t } = useTranslation('documents');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const bindingRef = useRef<EditorBinding | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  const saveRef = useRef<() => Promise<OfficeSaveResult>>(async () => 'error');
  saveRef.current = async () => {
    const binding = bindingRef.current;
    if (!binding?.save) {
      return 'error';
    }
    const blob = await binding.save();
    const arrayBuffer = await blob.arrayBuffer();
    const result = await onSaveBytes(new Uint8Array(arrayBuffer));
    if (result === 'saved') {
      binding.markClean?.();
    }
    return result;
  };

  useImperativeHandle(ref, () => ({ save: () => saveRef.current() }), []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return undefined;
    }

    let cancelled = false;
    let binding: EditorBinding | null = null;
    setStatus('loading');
    setError(null);

    (async () => {
      try {
        const { mountEditor } = await import('xlsx-vanilla-viewer');
        if (cancelled) return;
        host.innerHTML = '';
        binding = mountEditor(host, {
          bytes: bytes.slice(),
          fileName,
          readOnly: false,
          // Share/comment/add-in affordances do not fit a workspace-file model.
          // Candidate ids from the ribbon registry; unknown ids are dropped.
          hiddenActions: ['add-ins', 'addIns', 'comments', 'office-ribbon-comments'],
          customization: {
            capabilities: { share: false, comment: false },
          },
          onDirtyChange,
          storage: {
            save: async (saveBytes: Uint8Array) => {
              const result = await onSaveBytes(saveBytes);
              if (result !== 'saved') {
                throw new Error(result === 'conflict' ? t('conflict.message') : t('saveError.generic'));
              }
              binding?.markClean?.();
            },
          },
        }) as EditorBinding;
        bindingRef.current = binding;
        setStatus('ready');
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
      bindingRef.current = null;
      try {
        binding?.destroy?.();
      } catch {
        // teardown is best-effort
      }
      host.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes, fileName, version]);

  if (status === 'error') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-white p-8 text-center dark:bg-neutral-950">
        <p className="text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
          {t('viewer.error')}
        </p>
        {error && (
          <p className="max-w-md break-words text-[12px] text-neutral-500 dark:text-neutral-400">{error}</p>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-white dark:bg-neutral-950">
      {status === 'loading' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/85 dark:bg-neutral-950/85">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-600 dark:border-neutral-600 dark:border-t-neutral-300" />
        </div>
      )}
      <div ref={hostRef} className="h-full w-full" data-testid="xlsx-viewer-host" />
    </div>
  );
});

export default XlsxPreview;