export type OfficeDocumentFormat = 'docx' | 'xlsx' | 'pptx';

/** Outcome of persisting viewer-serialized bytes through the write lane. */
export type OfficeSaveResult = 'saved' | 'conflict' | 'error';

export type OfficeWriteResponse = {
  size: number;
  sha256: string;
};

const OFFICE_EXTENSIONS: Record<string, OfficeDocumentFormat> = {
  docx: 'docx',
  xlsx: 'xlsx',
  pptx: 'pptx',
};

export const getOfficeFormat = (filename: string): OfficeDocumentFormat | null => {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return OFFICE_EXTENSIONS[ext] ?? null;
};