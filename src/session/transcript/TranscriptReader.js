import { logCaughtError } from "../diagnostics/catchLog.js";
import { readFile, stat } from "node:fs/promises";
import { decodeTranscriptEntry, UnsupportedTranscriptFormatError } from "./TranscriptFormat.js";
export const DEFAULT_MAX_TRANSCRIPT_READ_BYTES = 50 * 1024 * 1024;
export async function readTranscript(path, options = {}) {
    let content;
    try {
        const fileStat = await stat(path);
        const maxBytes = options.maxBytes ?? DEFAULT_MAX_TRANSCRIPT_READ_BYTES;
        if (fileStat.size > maxBytes) {
            return {
                entries: [],
                diagnostics: [
                    {
                        code: "transcript_too_large",
                        severity: "error",
                        message: `Transcript ${path} is larger than ${maxBytes} bytes.`,
                    },
                ],
            };
        }
        content = await readFile(path, "utf8");
    }
    catch (error) {
        logCaughtError("src/session/transcript/TranscriptReader.ts:33 readTranscript", error, {}, { expected: isNotFoundError(error) });
        if (isNotFoundError(error)) {
            return {
                entries: [],
                diagnostics: [
                    {
                        code: "transcript_missing",
                        severity: "warning",
                        message: `Transcript ${path} does not exist.`,
                    },
                ],
            };
        }
        throw error;
    }
    const entries = [];
    const diagnostics = [];
    let unsupportedFormat = false;
    const lines = content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (!line.trim()) {
            continue;
        }
        try {
            const parsed = decodeTranscriptEntry(JSON.parse(line));
            if (parsed) {
                entries.push(parsed);
            }
            else {
                diagnostics.push({
                    code: "transcript_entry_invalid",
                    severity: "error",
                    message: "Transcript entry has an invalid shape.",
                    line: index + 1,
                });
            }
        }
        catch (error) {
            logCaughtError("src/session/transcript/TranscriptReader.ts:70 readTranscript", error, {});
            if (error instanceof UnsupportedTranscriptFormatError)
                unsupportedFormat = true;
            diagnostics.push({
                code: error instanceof UnsupportedTranscriptFormatError ? "transcript_format_unsupported" : "transcript_line_invalid",
                severity: "error",
                message: error instanceof Error ? error.message : "Transcript line is not valid JSON.",
                line: index + 1,
            });
        }
    }
    entries.sort((left, right) => {
        if (left.sequence !== right.sequence)
            return left.sequence - right.sequence;
        return left.createdAt.localeCompare(right.createdAt);
    });
    return { entries: unsupportedFormat ? [] : entries, diagnostics };
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isNotFoundError(error) {
    return isRecord(error) && error.code === "ENOENT";
}
