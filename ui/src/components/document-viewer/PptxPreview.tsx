import 'pptx-vanilla-viewer/styles.css';
import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { OfficeSaveResult } from './types';

type PptxPreviewProps = {
  bytes: Uint8Array;
  fileName: string;
  version: number;
  /** Persist viewer-serialized bytes; resolves with the save outcome. */
  onSaveBytes: (bytes: Uint8Array) => Promise<OfficeSaveResult>;
  onDirtyChange: (dirty: boolean) => void;
};

export type OfficeEditorHandle = {
  /** Trigger the viewer's save (serialize + persist + acknowledge revision). */
  save: () => Promise<OfficeSaveResult>;
};

type ViewerInstance = {
  destroy?: () => void;
  isDirty?: () => boolean;
  getSaveSnapshot?: () => Promise<{ revision: number; content: Uint8Array }>;
  acknowledgeSave?: (revision: number) => { status: string };
};

/**
 * Editable PPTX surface via pptx-vanilla-viewer's createPptxViewer (source
 * accepts raw bytes). The package ships its own stylesheet, which rides along
 * in this lazy chunk. AI / collaboration / comments features and the share
 * capability are switched off — they do not fit a workspace-file model.
 *
 * Two save paths:
 *  - viewer-driven (File > Save / Ctrl+S) -> host `storage.save()` hook;
 *  - host-driven (header Save button) -> getSaveSnapshot() + acknowledgeSave().
 */
const PptxPreview = forwardRef<OfficeEditorHandle, PptxPreviewProps>(function PptxPreview(
  { bytes, fileName, version, onSaveBytes, onDirtyChange },
  ref,
) {
  const { t } = useTranslation('documents');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<ViewerInstance | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  const saveRef = useRef<() => Promise<OfficeSaveResult>>(async () => 'error');
  saveRef.current = async () => {
    const instance = instanceRef.current;
    if (!instance?.getSaveSnapshot) {
      return 'error';
    }
    const snapshot = await instance.getSaveSnapshot();
    const result = await onSaveBytes(snapshot.content);
    if (result === 'saved') {
      // Acknowledging the snapshot's revision makes the deck clean iff no edit
      // landed while we were saving; otherwise it correctly stays dirty.
      instance.acknowledgeSave?.(snapshot.revision);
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
    let instance: ViewerInstance | null = null;
    setStatus('loading');
    setError(null);

    (async () => {
      try {
        const { createPptxViewer } = await import('pptx-vanilla-viewer');
        if (cancelled) return;
        host.innerHTML = '';
        instance = createPptxViewer(host, {
          source: bytes.slice(),
          fileName,
          editable: true,
          onDirtyChange,
          customization: {
            disabledFeatures: ['ai', 'collaboration', 'comments'],
            capabilities: { share: false, comment: false },
          },
          storage: {
            save: async (saveBytes: Uint8Array) => {
              const result = await onSaveBytes(saveBytes);
              if (result !== 'saved') {
                throw new Error(result === 'conflict' ? t('conflict.message') : t('saveError.generic'));
              }
            },
          },
        }) as ViewerInstance;
        instanceRef.current = instance;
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
      instanceRef.current = null;
      try {
        instance?.destroy?.();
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
      <div ref={hostRef} className="h-full w-full" data-testid="pptx-viewer-host" />
    </div>
  );
});

export default PptxPreview;