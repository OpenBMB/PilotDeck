import type { ChatAttachment } from '../types/types';

export function formatBytes(bytes: number | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

const TRANSIENT_UPLOAD_PATH = /(?:^|\/)\.tmp\/chat-uploads\//;

export function isTransientUploadAttachment(attachment: ChatAttachment): boolean {
  if (attachment.uploadId || attachment.attachmentId) return true;
  const candidate = String(attachment.path || attachment.filePath || '').replace(/\\/g, '/');
  return TRANSIENT_UPLOAD_PATH.test(candidate);
}
