import { Download, Maximize2, Save, X } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodeEditorFile } from '../code-editor/types/types';
import { getOfficeFormat } from './types';
import type { OfficeEditorHandle } from './DocxPreview';
import { useOfficeDocument } from './useOfficeDocument';

const DocxPreview = lazy(() => import('./DocxPreview'));
const XlsxPreview = lazy(() => import('./XlsxPreview'));
const PptxPreview = lazy(() => import('./PptxPreview'));

const MIME_BY_FORMAT = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

type DocumentViewerProps = {
  file: CodeEditorFile;
  projectName?: string;
  isSidebar: boolean;
  isFullscreen: boolean;
  /** The editor file tab bar (EditorSidebar passes it as headerPrefix). */
  headerPrefix?: ReactNode | null;
  /** Reports this document's dirty state to the editor tab system. */
  onDirtyChange?: (dirty: boolean) => void;
  onClose: () => void;
  onToggleFullscreen: () => void;
};

// TS 5.7+ types Uint8Array<ArrayBufferLike>, which BlobPart rejects on some
// lib settings; copying through a real ArrayBuffer keeps this portable.
const toBlobPart = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

function PreviewSpinner({ label }: { label?: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-600 dark:border-neutral-600 dark:border-t-neutral-300" />
      {label && <p className="text-[12px] text-neutral-500 dark:text-neutral-400">{label}</p>}
    </div>
  );
}

/**
 * Office-document editor shell for the file editor lane. Renders .docx/.xlsx/
 * .pptx with the lazy vanilla viewers mounted in EDITABLE mode — the viewers
 * own their view/edit chrome; this shell adds the workspace save lane (dirty
 * dot, Save, conflict dialog, beforeunload guard). Inserted into CodeEditor.tsx
 * ahead of the generic binary-file fallback.
 */
export default function DocumentViewer({
  file,
  projectName,
  isSidebar,
  isFullscreen,
  headerPrefix,
  onDirtyChange,
  onClose,
  onToggleFullscreen,
}: DocumentViewerProps) {
  const { t } = useTranslation('documents');
  const format = getOfficeFormat(file.name);
  const {
    bytes,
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
  } = useOfficeDocument({ file, projectName });

  const [dirty, setDirty] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const editorRef = useRef<OfficeEditorHandle | null>(null);

  // Guard against losing unsaved edits on tab close / refresh.
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Reset dirty when a new file/version loads.
  useEffect(() => {
    setDirty(false);
  }, [file.path, version]);

  // Mirror dirty state into the editor tab system (tab modified-dot and the
  // tab-close unsaved-changes guard); clear it on unmount so a remounted or
  // replaced file never leaves a stale dot on its tab.
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const handleSave = useCallback(async () => {
    await editorRef.current?.save();
  }, []);

  const handleDownload = () => {
    if (!bytes || !format) {
      return;
    }
    const blob = new Blob([toBlobPart(bytes)], { type: MIME_BY_FORMAT[format] });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.name;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const requestClose = () => {
    if (dirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  const iconBtn =
    'flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100';

  const header = (
    <div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-neutral-200 bg-white px-4 py-2 dark:border-neutral-800 dark:bg-neutral-950">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <h3 className="truncate text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
          {file.name}
        </h3>
        {dirty && (
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
            title={t('dirty')}
            data-testid="dirty-indicator"
          />
        )}
        {saveSuccess && (
          <span className="shrink-0 text-[12px] text-emerald-600 dark:text-emerald-400">{t('saved')}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !dirty}
          className={`${iconBtn} disabled:cursor-not-allowed disabled:opacity-40`}
          title={t('header.save')}
          data-testid="save-button"
        >
          <Save className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={handleDownload} className={iconBtn} title={t('header.download')}>
          <Download className="h-3.5 w-3.5" />
        </button>
        {!isSidebar && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            className={iconBtn}
            title={isFullscreen ? t('header.exitFullscreen') : t('header.fullscreen')}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={requestClose}
          className={iconBtn}
          title={t('header.close')}
          data-testid="document-close-button"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  let body;
  if (loading) {
    body = <PreviewSpinner label={t('loading', { fileName: file.name })} />;
  } else if (loadError) {
    body = (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-white p-8 text-center dark:bg-neutral-950">
        <p className="text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
          {t('loadError.title')}
        </p>
        <p className="max-w-md break-words text-[12px] text-neutral-500 dark:text-neutral-400">{loadError}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={reload}
            className="rounded-md bg-neutral-900 px-4 py-1.5 text-[13px] text-white transition-colors hover:opacity-90 dark:bg-neutral-100 dark:text-neutral-900"
          >
            {t('loadError.retry')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-neutral-300 px-4 py-1.5 text-[13px] text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {t('header.close')}
          </button>
        </div>
      </div>
    );
  } else if (!format) {
    body = (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-white p-8 text-center dark:bg-neutral-950">
        <p className="text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
          {t('unsupported.title')}
        </p>
        <p className="text-[12px] text-neutral-500 dark:text-neutral-400">{t('unsupported.message')}</p>
      </div>
    );
  } else {
    const baseProps = {
      fileName: file.name,
      version,
      onSaveBytes: save,
      onDirtyChange: setDirty,
    };
    body = (
      <Suspense fallback={<PreviewSpinner label={t('viewer.loading')} />}>
        {format === 'docx' && bytes ? <DocxPreview ref={editorRef} bytes={bytes} {...baseProps} /> : null}
        {format === 'xlsx' && bytes ? <XlsxPreview ref={editorRef} bytes={bytes} {...baseProps} /> : null}
        {format === 'pptx' && bytes ? <PptxPreview ref={editorRef} bytes={bytes} {...baseProps} /> : null}
      </Suspense>
    );
  }

  const saveErrorBanner = saveError ? (
    <div className="border-b border-red-200/60 bg-red-50 px-4 py-1.5 text-xxs text-red-700 dark:border-red-900/40 dark:bg-red-900/10 dark:text-red-300">
      {saveError}
    </div>
  ) : null;

  const conflictDialog = conflict ? (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-5 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
        <p className="text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
          {t('conflict.title')}
        </p>
        <p className="mt-2 text-[12px] text-neutral-500 dark:text-neutral-400">{t('conflict.message')}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              clearConflict();
              reload();
            }}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-[12px] text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {t('conflict.reload')}
          </button>
          <button
            type="button"
            onClick={() => forceSave()}
            className="rounded-md bg-neutral-900 px-3 py-1.5 text-[12px] text-white transition-colors hover:opacity-90 dark:bg-neutral-100 dark:text-neutral-900"
          >
            {t('conflict.overwrite')}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const closeDialog = confirmClose ? (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-5 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
        <p className="text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
          {t('unsaved.title')}
        </p>
        <p className="mt-2 text-[12px] text-neutral-500 dark:text-neutral-400">{t('unsaved.message')}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmClose(false)}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-[12px] text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {t('unsaved.stay')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-red-600 px-3 py-1.5 text-[12px] text-white transition-colors hover:opacity-90"
          >
            {t('unsaved.discard')}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const overlays = (
    <>
      {conflictDialog}
      {closeDialog}
    </>
  );

  // The editor file tab strip (EditorSidebar's headerPrefix), rendered above
  // the document header exactly like CodeEditorBinaryFile does, so office
  // documents keep tab switching, the modified-dot, and the close guard.
  const tabBarStrip = headerPrefix ? (
    <div
      className="shrink-0 border-b border-neutral-200 dark:border-neutral-800"
      data-testid="editor-tab-bar-host"
    >
      {headerPrefix}
    </div>
  ) : null;

  if (isSidebar) {
    return (
      <div className="relative flex h-full w-full flex-col bg-white dark:bg-neutral-950">
        {tabBarStrip}
        {header}
        {saveErrorBanner}
        <div className="flex-1 overflow-hidden">{body}</div>
        {overlays}
      </div>
    );
  }

  const innerClassName = isFullscreen
    ? 'flex h-full w-full flex-col bg-white dark:bg-neutral-950'
    : 'flex h-full w-full flex-col bg-white dark:bg-neutral-950 md:h-[85vh] md:max-h-[85vh] md:max-w-6xl md:rounded-xl md:border md:border-neutral-200 md:shadow-xl dark:md:border-neutral-800';

  return (
    <div className="fixed inset-0 z-[9999] md:flex md:items-center md:justify-center md:bg-black/40 md:p-4 md:backdrop-blur-sm">
      <div className={`relative ${innerClassName}`}>
        {tabBarStrip}
        {header}
        {saveErrorBanner}
        <div className="flex-1 overflow-hidden">{body}</div>
        {overlays}
      </div>
    </div>
  );
}