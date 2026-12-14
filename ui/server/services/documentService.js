/**
 * documentService.js — helpers for the PilotDeck UI office-document lane
 * (.docx/.xlsx/.pptx).
 *
 * Editing itself happens entirely client-side: the vanilla viewers
 * (docx/xlsx/pptx-vanilla-viewer) are mounted in editable mode and serialize
 * the edited document themselves. This service therefore never parses OOXML —
 * it only provides the small pure helpers the route layer needs (format
 * detection and content hashing). ooxml-core stays a product dependency for
 * future headless/agent use, but is deliberately NOT imported here.
 */
import { createHash } from 'node:crypto';

export const OFFICE_FORMATS = ['docx', 'xlsx', 'pptx'];

export function sha256Of(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function isOfficeFormat(format) {
  return OFFICE_FORMATS.includes(String(format || '').toLowerCase());
}