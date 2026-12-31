import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FileTypeIcon } from '../../../file-tree/components/FileTypeIcon';
import { useAttachmentImagePreview } from '../../hooks/useAttachmentImagePreview';
import { attachmentPreviewKind } from '../../utils/attachmentPreviewKind';
import { formatBytes } from '../../utils/messageFileCardUtils';

const MIME_FRIENDLY_LABELS: Record<string, string> = {
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  'application/msword': 'DOC',
  'application/vnd.ms-excel': 'XLS',
  'application/vnd.ms-powerpoint': 'PPT',
  'application/pdf': 'PDF',
  'application/zip': 'ZIP',
  'application/x-tar': 'TAR',
  'application/gzip': 'GZ',
  'text/plain': 'TXT',
  'text/csv': 'CSV',
  'text/markdown': 'MD',
  'application/json': 'JSON',
  'application/xml': 'XML',
};

function getFileTypeLabel(file: File): string {
  const ext = file.name.includes('.') ? file.name.split('.').pop()?.toUpperCase() : undefined;
  if (ext && ext !== file.name.toUpperCase()) return ext;
  const friendly = MIME_FRIENDLY_LABELS[file.type.toLowerCase()];
  if (friendly) return friendly;
  if (file.type.includes('/')) {
    const sub = file.type.split('/').pop() || '';
    if (sub.length <= 10 && !sub.includes('.')) return sub.toUpperCase();
  }
  return 'FILE';
}

interface ImageAttachmentProps {
  file: File;
  onRemove: () => void;
  onRetry?: () => void;
  onPreview?: () => void;
  uploadProgress?: number;
  error?: string;
}

const ImageAttachment = ({
  file,
  onRemove,
  onRetry,
  onPreview,
  uploadProgress,
  error,
}: ImageAttachmentProps) => {
  const { t } = useTranslation('chat');
  const isImage = attachmentPreviewKind(file) === 'image';
  const preview = useAttachmentImagePreview(isImage ? file : null, 256);

  const uploading = uploadProgress !== undefined && uploadProgress < 100 && !error;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onPreview}
        disabled={!onPreview}
        title={file.name}
        aria-label={t('attachmentPreview.open', { name: file.name })}
        className="block overflow-hidden rounded-xl bg-muted/40 text-left ring-1 ring-border hover:ring-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
      >
        {isImage ? (
          <img src={preview?.url} alt={file.name} className="h-20 w-20 object-cover" />
        ) : (
          <span className="flex h-20 w-44 items-center gap-2.5 px-3 text-foreground">
            <FileTypeIcon filename={file.name} mimeType={file.type} className="h-10 w-10" />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium">{file.name}</span>
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                {getFileTypeLabel(file)} · {formatBytes(file.size)}
              </span>
            </span>
          </span>
        )}
      </button>
      {uploading && (
        <div
          role="progressbar"
          aria-label={t('input.uploading', { defaultValue: 'Uploading…' })}
          aria-valuenow={Math.round(uploadProgress)}
          className="pointer-events-none absolute inset-0 flex items-end overflow-hidden rounded-xl"
        >
          <div className="h-1 w-full bg-muted">
            <div
              className="h-full bg-[var(--brand)] transition-[width] dark:bg-[var(--brand-strong)]"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}
      {uploadProgress === 100 && !error && (
        <span className="sr-only" role="status">{t('input.uploadComplete', { defaultValue: 'Upload complete' })}</span>
      )}
      {error ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl bg-red-600/85 px-2 text-center text-white">
          <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
          <span className="line-clamp-2 text-[10px]" title={error}>{error}</span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="pointer-events-auto rounded bg-white/95 px-2 py-1 text-[10px] font-medium text-red-700 hover:bg-white"
            >
              {t('input.retryUpload', { defaultValue: 'Retry' })}
            </button>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        onClick={onRemove}
        className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border border-border bg-popover text-popover-foreground shadow-sm hover:bg-secondary"
        aria-label={uploading
          ? t('input.cancelUpload', { file: file.name, defaultValue: `Cancel upload ${file.name}` })
          : t('input.removeAttachment', { file: file.name, defaultValue: `Remove attachment ${file.name}` })}
      >
        <X size={12} strokeWidth={2.25} aria-hidden="true" />
      </button>
    </div>
  );
};

export default ImageAttachment;
