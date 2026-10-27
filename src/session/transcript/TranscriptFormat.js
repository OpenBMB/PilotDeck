export const CURRENT_TRANSCRIPT_FORMAT_VERSION = 1;
export class UnsupportedTranscriptFormatError extends Error {
    version;
    constructor(version) {
        super(`Unsupported transcript format version: ${String(version)}`);
        this.version = version;
        this.name = "UnsupportedTranscriptFormatError";
    }
}
/** Unmarked legacy records already use the current logical event fields. */
export function decodeTranscriptEntry(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        return undefined;
    const record = value;
    if (record.transcriptFormatVersion !== undefined && record.transcriptFormatVersion !== 0
        && record.transcriptFormatVersion !== CURRENT_TRANSCRIPT_FORMAT_VERSION) {
        throw new UnsupportedTranscriptFormatError(record.transcriptFormatVersion);
    }
    if (typeof record.type !== "string" || typeof record.sessionId !== "string" || typeof record.turnId !== "string"
        || typeof record.sequence !== "number" || typeof record.createdAt !== "string")
        return undefined;
    const { transcriptFormatVersion: _version, ...entry } = record;
    return entry;
}
export function encodeTranscriptEntry(entry) {
    return JSON.stringify({ ...entry, transcriptFormatVersion: CURRENT_TRANSCRIPT_FORMAT_VERSION });
}
