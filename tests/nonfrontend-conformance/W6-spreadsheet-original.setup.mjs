import { vi } from 'vitest';
vi.mock('../../ui/server/services/officePreview.js', () => ({
  LIBREOFFICE_TIMEOUT_MS: 100,
  OFFICE_PREVIEW_CACHE_DIR: '/controlled/unreachable-cache',
  convertOfficeDocumentToPdf: () => { throw new Error('conversion forbidden'); },
  createLibreOfficeConversionWorkspace: () => { throw new Error('workspace forbidden'); },
  getLibreOfficeStatus: () => { throw new Error('native status forbidden'); },
}));
vi.mock('crypto', () => ({ default: { createHash() { throw new Error('integrity operation forbidden'); } } }));
