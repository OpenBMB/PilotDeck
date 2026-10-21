import type { AgentTranscriptEntry } from "./TranscriptEntry.js";

export const CURRENT_TRANSCRIPT_FORMAT_VERSION = 1;

export class UnsupportedTranscriptFormatError extends Error {
  constructor(readonly version: unknown) {
    super(`Unsupported transcript format version: ${String(version)}`);
    this.name = "UnsupportedTranscriptFormatError";
  }
}

/** Unmarked legacy records already use the current logical event fields. */
export function decodeTranscriptEntry(value: unknown): AgentTranscriptEntry | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  if (record.transcriptFormatVersion !== undefined && record.transcriptFormatVersion !== 0
    && record.transcriptFormatVersion !== CURRENT_TRANSCRIPT_FORMAT_VERSION) {
    throw new UnsupportedTranscriptFormatError(record.transcriptFormatVersion);
  }
  if (typeof record.type !== "string" || typeof record.sessionId !== "string" || typeof record.turnId !== "string"
    || typeof record.sequence !== "number" || typeof record.createdAt !== "string") return undefined;
  const { transcriptFormatVersion: _version, ...entry } = record;
  return entry as AgentTranscriptEntry;
}

export function encodeTranscriptEntry(entry: AgentTranscriptEntry): string {
  return JSON.stringify({ ...entry, transcriptFormatVersion: CURRENT_TRANSCRIPT_FORMAT_VERSION });
}
